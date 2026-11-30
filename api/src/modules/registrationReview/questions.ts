import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { mtoSettings } from '#/db/schema.ts';
import { MEMBERSHIP_TYPES, type MembershipTypeId } from '#/fields.ts';
import { logger } from '#/logger.ts';
import { reads } from '#/orpc.ts';
import defaults from './questions.json' with { type: 'json' };

const label = z.string().trim().min(1).max(120);

export const optionValue = (value: string) =>
  value
    .replace(/[,{}"\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);

const QuestionType = z.enum([
  'text',
  'longText',
  'date',
  'boolean',
  'select',
  'multiSelect',
  'files',
]);

const Condition = z.object({
  field: z.string(),
  operator: z.literal('eq'),
  value: z.union([z.string(), z.boolean()]),
});

const Question = z.object({
  key: z.string().regex(/^[a-z][a-zA-Z0-9_]{0,49}$/),
  label,
  type: QuestionType,
  options: z.array(z.object({ value: z.string(), label })).default([]),
  required: z.boolean(),
  group: z.string(),
  visibleWhen: Condition.optional(),
  hiddenWhen: Condition.optional(),
});

const Defaults = z.record(
  z.enum(MEMBERSHIP_TYPES),
  z.object({
    groups: z.array(z.object({ code: z.string(), label, layoutKey: z.string() })),
    fields: z.array(Question),
  }),
);

const DEFAULTS = Defaults.parse(defaults);

const text = z.string().trim().max(300);
const Label = z.object({ mn: text.min(1), en: text });
const RetiredCondition = z.object({ key: z.string(), value: z.union([text, z.boolean()]) });

const RetiredForm = z.object({
  fields: z.record(
    z.string(),
    z.object({
      label: Label.partial().optional(),
      required: z.boolean().optional(),
      hidden: z.boolean().optional(),
    }),
  ),
  custom: z.array(
    z.object({
      key: z.string().regex(/^custom_[a-f0-9]{8}$/),
      kind: z.enum(['text', 'textarea', 'date', 'select', 'checkbox_group', 'file', 'file_list']),
      label: Label,
      required: z.boolean(),
      options: z.array(z.object({ value: text.min(1), label: Label })).optional(),
      showWhen: RetiredCondition.optional(),
      hideWhen: RetiredCondition.optional(),
      group: z.string(),
    }),
  ),
  order: z.record(z.string(), z.array(z.string())),
});

const RetiredForms = z.record(z.string(), z.unknown());

const CUSTOM_TYPES = {
  text: 'text',
  textarea: 'longText',
  date: 'date',
  select: 'select',
  checkbox_group: 'multiSelect',
  file: 'files',
  file_list: 'files',
} as const;

const OTHER_GROUP = { code: 'other.custom', label: 'Нэмэлт асуулт', layoutKey: '' };

type Question = z.infer<typeof Question>;

type RetiredForm = z.infer<typeof RetiredForm>;

const QuestionRow = Question.omit({ group: true }).extend({
  membershipTypeId: z.enum(MEMBERSHIP_TYPES),
  groupCode: z.string(),
  hidden: z.boolean(),
});

const GroupRow = z.object({ membershipTypeId: z.enum(MEMBERSHIP_TYPES), code: z.string(), label });

const conditionOf = (
  when: z.infer<typeof RetiredCondition> | undefined,
  keys: Set<string>,
): z.infer<typeof Condition> | undefined =>
  when && keys.has(when.key)
    ? {
        field: when.key,
        operator: 'eq',
        value: typeof when.value === 'boolean' ? when.value : optionValue(when.value),
      }
    : undefined;

const customQuestions = (form: RetiredForm, codeOf: Map<string, string>, keys: Set<string>) =>
  form.custom.flatMap((custom): Question[] => {
    const parsed = Question.safeParse({
      key: custom.key,
      label: custom.label.mn,
      type: CUSTOM_TYPES[custom.kind],
      options: (custom.options ?? []).map((option) => ({
        value: optionValue(option.value),
        label: option.label.mn,
      })),
      required: custom.required,
      group: codeOf.get(custom.group) ?? OTHER_GROUP.code,
      visibleWhen: conditionOf(custom.showWhen, keys),
      hiddenWhen: conditionOf(custom.hideWhen, keys),
    });

    return parsed.success ? [parsed.data] : [];
  });

const ordered = (questions: Question[], form: RetiredForm, codeOf: Map<string, string>) => {
  const rank = new Map(
    Object.entries(form.order).flatMap(([groupKey, keys]) =>
      keys.map((key, index) => [`${codeOf.get(groupKey) ?? groupKey}:${key}`, index]),
    ),
  );

  const at = (question: Question) =>
    rank.get(`${question.group}:${question.key}`) ?? Number.MAX_SAFE_INTEGER;

  return questions
    .map((question, index) => ({ question, index }))
    .toSorted((a, b) =>
      a.question.group === b.question.group
        ? at(a.question) - at(b.question) || a.index - b.index
        : a.index - b.index,
    )
    .map(({ question }) => question);
};

const typeQuestions = (membershipTypeId: MembershipTypeId, retired: unknown, orgId: string) => {
  const { groups, fields } = DEFAULTS[membershipTypeId];
  const parsed = RetiredForm.safeParse(retired ?? { fields: {}, custom: [], order: {} });

  if (!parsed.success) {
    logger.warn({ orgId, membershipTypeId }, 'retired registration form changes are unreadable');
  }

  const form = parsed.success ? parsed.data : { fields: {}, custom: [], order: {} };
  const codeOf = new Map(groups.map((group) => [group.layoutKey, group.code]));
  const keys = new Set(fields.map((field) => field.key));

  const changed = fields.map((field) => {
    const change = form.fields[field.key];

    return {
      question: {
        ...field,
        label: label.safeParse(change?.label?.mn).data ?? field.label,
        required: change?.required ?? field.required,
      },
      hidden: change?.hidden ?? false,
    };
  });

  const hidden = new Set(
    changed.filter((entry) => entry.hidden).map(({ question }) => question.key),
  );

  const questions = ordered(
    [...changed.map(({ question }) => question), ...customQuestions(form, codeOf, keys)],
    form,
    codeOf,
  );

  const used = new Set(questions.map((question) => question.group));

  return {
    groups: [...groups, OTHER_GROUP]
      .filter((group) => used.has(group.code))
      .map(({ code, label: groupLabel }) => ({ membershipTypeId, code, label: groupLabel })),
    fields: questions.map(({ group, ...question }) => ({
      ...question,
      membershipTypeId,
      groupCode: group,
      hidden: hidden.has(question.key),
    })),
  };
};

const registrationQuestions = reads(PERMISSIONS.settings.manage)
  .route({
    method: 'GET',
    summary: 'List the registration questions to add to Data model, one set per membership type',
  })
  .input(z.object({}))
  .output(z.object({ groups: z.array(GroupRow), fields: z.array(QuestionRow) }))
  .handler(async ({ context: { tx, member } }) => {
    const [saved] = await tx
      .select({ registrationForms: mtoSettings.registrationForms })
      .from(mtoSettings)
      .limit(1);

    const retired = RetiredForms.safeParse(saved?.registrationForms).data ?? {};

    const types = MEMBERSHIP_TYPES.map((membershipTypeId) =>
      typeQuestions(membershipTypeId, retired[membershipTypeId], member.orgId),
    );

    return {
      groups: types.flatMap((type) => type.groups),
      fields: types.flatMap((type) => type.fields),
    };
  });

export const registrationReviewQuestions = { registrationQuestions };
