import { z } from 'zod';

const text = z.string().trim().max(300);
const key = z.string().min(1).max(200);
const Label = z.strictObject({ mn: text.min(1), en: text });
const Condition = z.strictObject({ key, value: z.union([text, z.boolean()]) });

const Option = z.strictObject({ value: text.min(1), label: Label });

const Options = z
  .array(Option)
  .min(1)
  .max(50)
  .refine((options) => new Set(options.map(({ value }) => value)).size === options.length, {
    message: 'Each option needs its own value',
  });

const FieldChange = z.strictObject({
  label: Label.partial().optional(),
  required: z.boolean().optional(),
  hidden: z.boolean().optional(),
  options: Options.optional(),
  showWhen: Condition.nullable().optional(),
  hideWhen: Condition.nullable().optional(),
  other: z.boolean().optional(),
});

const CustomField = z
  .strictObject({
    key: z.string().regex(/^custom_[a-f0-9]{8}$/),
    kind: z.enum(['text', 'textarea', 'date', 'select', 'checkbox_group', 'file', 'file_list']),
    label: Label,
    required: z.boolean(),
    options: Options.optional(),
    showWhen: Condition.optional(),
    hideWhen: Condition.optional(),
    other: z.boolean().optional(),
    branching: z.boolean().optional(),
    group: key,
    archivedAt: z.iso.datetime().optional(),
  })
  .refine(({ kind, options }) => (kind === 'select' || kind === 'checkbox_group') === !!options, {
    path: ['options'],
    message: 'Only a choice question has options',
  })
  .refine(({ options, other }) => !other || !!options, {
    path: ['other'],
    message: 'Only a choice question has an Other answer',
  })
  .refine(({ kind, branching }) => !branching || kind === 'select', {
    path: ['branching'],
    message: 'Only a single choice question can branch',
  });

const GroupChange = z.strictObject({ label: Label.partial() });

const CustomGroup = z.strictObject({
  key: z.string().regex(/^group_[a-f0-9]{8}$/),
  tab: key,
  label: Label,
  archivedAt: z.iso.datetime().optional(),
});

const TabChange = z.strictObject({ label: Label.partial() });

const CustomTab = z.strictObject({
  key: z.string().regex(/^tab_[a-f0-9]{8}$/),
  label: Label,
  archivedAt: z.iso.datetime().optional(),
});

const Archived = z.record(key, z.iso.datetime());

export const RegistrationForm = z
  .strictObject({
    fields: z.record(key, FieldChange),
    custom: z.array(CustomField).max(50),
    order: z.record(key, z.array(key).max(250)),
    groupOrder: z.record(key, z.array(key).max(250)).optional(),
    groups: z.record(key, GroupChange).optional(),
    customGroups: z.array(CustomGroup).max(20).optional(),
    tabs: z.record(key, TabChange).optional(),
    customTabs: z.array(CustomTab).max(10).optional(),
    tabOrder: z.array(key).max(100).optional(),
    archivedGroups: Archived.optional(),
    archivedTabs: Archived.optional(),
  })
  .refine(
    ({ fields, order, groupOrder = {}, groups = {}, tabs = {}, archivedGroups = {} }) =>
      [fields, order, groupOrder, groups, tabs, archivedGroups].every(
        (changes) => Object.keys(changes).length <= 250,
      ),
    { message: 'The form has too many changes' },
  )
  .refine(({ custom }) => new Set(custom.map((field) => field.key)).size === custom.length, {
    path: ['custom'],
    message: 'Each question needs its own key',
  })
  .refine(
    ({ customGroups = [] }) =>
      new Set(customGroups.map((group) => group.key)).size === customGroups.length,
    { path: ['customGroups'], message: 'Each group needs its own key' },
  )
  .refine(
    ({ customTabs = [] }) => new Set(customTabs.map((tab) => tab.key)).size === customTabs.length,
    { path: ['customTabs'], message: 'Each tab needs its own key' },
  );

export type RegistrationFormValue = z.infer<typeof RegistrationForm>;
