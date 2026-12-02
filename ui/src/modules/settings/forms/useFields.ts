import { useTranslation } from 'react-i18next';
import type { RegistrationMembershipTypeId } from '@/contacts/useContacts.ts';
import { type Field, formForMembership, type Section } from '@/registrationReview/forms/model.ts';
import {
  fieldChangeKey,
  groupsAddable,
  questionsAddable,
  type RegistrationSection,
  registrationSections,
} from '@/registrationReview/forms/sections.ts';
import {
  type RegistrationForm,
  useRegistrationForms,
} from '@/registrationReview/forms/useRegistrationForms.ts';
import { CUSTOM_LIMIT, EMPTY_FORM } from './constants.ts';
import { type FieldType, fieldTypeOf } from './fieldTypes.ts';
import { heldOptions, logicCandidates } from './formFieldSchema.ts';

const FEE_QUESTION = 'guideRegistrationOption';

export type FormFieldRow = {
  id: string;
  membershipTypeId: RegistrationMembershipTypeId;
  key: string;
  changeKey: string;
  group: string;
  limited: boolean;
  siblings: string[];
  label: string;
  type: FieldType;
  required: boolean;
  builtInRequired: boolean;
  hidden: boolean;
  custom: boolean;
  editable: boolean;
  lock: string | undefined;
  dependents: string[];
};

export type FormFieldGroup = {
  membershipTypeId: RegistrationMembershipTypeId;
  key: string;
  tab: string;
  title: string;
  path: string;
  addable: boolean;
  custom: boolean;
  editable: boolean;
  dependents: string[];
  rows: FormFieldRow[];
};

export type ArchivedFormItem = {
  key: string;
  kind: 'group' | 'field';
  label: string;
  archivedAt: string;
  count: number;
};

const labelIn = (label: { mn: string; en: string }, language: string) =>
  (language.startsWith('mn') ? label.mn : label.en) || label.mn;

const archivedItems = (form: RegistrationForm, language: string): ArchivedFormItem[] => {
  const groups = (form.customGroups ?? []).flatMap(({ key, label, archivedAt }) =>
    archivedAt ? [{ key, archivedAt, label: labelIn(label, language) }] : [],
  );

  return [
    ...groups.map((group) => ({
      ...group,
      kind: 'group' as const,
      count: form.custom.filter((field) => field.group === group.key).length,
    })),
    ...form.custom.flatMap(({ key, label, archivedAt, group }) =>
      archivedAt && !groups.some((item) => item.key === group)
        ? [{ key, kind: 'field' as const, label: labelIn(label, language), archivedAt, count: 0 }]
        : [],
    ),
  ];
};

type RowSource = {
  type: RegistrationMembershipTypeId;
  form: RegistrationForm;
  asked: Field[];
  builtIn: Section[];
  editable: boolean;
  locks: { fee: string; dependents: string; branch: string };
};

const askedFields = (sections: RegistrationSection[]) =>
  sections
    .flatMap(({ groups }) => groups)
    .filter(({ repeat }) => !repeat)
    .flatMap(({ fields }) => fields)
    .filter(({ otherOf }) => otherOf === undefined);

const dependsOn = ({ showWhen, hideWhen }: Field, key: string) =>
  [showWhen, showWhen?.also, hideWhen].some((condition) => condition?.key === key);

const dependentsOf = (asked: Field[], keys: string[]) =>
  asked
    .filter((field) => !keys.includes(field.key) && keys.some((key) => dependsOn(field, key)))
    .map(({ label }) => label);

const lockOf = (key: string, tab: string, dependents: string[], locks: RowSource['locks']) => {
  if (tab === 'general') return locks.branch;

  if (key === FEE_QUESTION) return locks.fee;

  return dependents.length ? locks.dependents : undefined;
};

const groupRows = (group: Section, tab: string, source: RowSource): FormFieldRow[] => {
  const asked = group.fields.filter(({ otherOf }) => otherOf === undefined);
  const siblings = asked.map(({ key }) => key);
  const builtIn = source.builtIn.find(({ key }) => key === group.key)?.fields ?? [];

  const limited = !questionsAddable(tab, group);

  return asked.map((field) => {
    const changeKey = fieldChangeKey(group, field.key);
    const custom = !limited && source.form.custom.some(({ key }) => key === field.key);
    const dependents = group.repeat ? [] : dependentsOf(source.asked, [field.key]);

    return {
      id: `${source.type}:${group.key}:${field.key}`,
      membershipTypeId: source.type,
      key: field.key,
      changeKey,
      group: group.key,
      limited,
      siblings,
      label: field.label,
      type: fieldTypeOf(field),
      required: field.required,
      builtInRequired: builtIn.find(({ key }) => key === field.key)?.required ?? field.required,
      hidden: source.form.fields[changeKey]?.hidden === true,
      custom,
      editable: source.editable,
      lock: custom ? undefined : lockOf(field.key, tab, dependents, source.locks),
      dependents,
    };
  });
};

export const builtInGroup = (
  { membershipTypeId, group }: Pick<FormFieldRow, 'membershipTypeId' | 'group'>,
  language: string,
) =>
  registrationSections(
    membershipTypeId,
    formForMembership(membershipTypeId)?.sections ?? [],
    language,
    '',
  )
    .flatMap(({ groups }) => groups)
    .find((item) => item.key === group);

export const builtInGroupTitles = (
  membershipTypeId: RegistrationMembershipTypeId,
  group: string,
) => ({
  mn: builtInGroup({ membershipTypeId, group }, 'mn')?.title ?? '',
  en: builtInGroup({ membershipTypeId, group }, 'en')?.title ?? '',
});

export const builtInField = (row: FormFieldRow, language: string) =>
  builtInGroup(row, language)?.fields.find((field) => field.key === row.key);

export const builtInLabels = (row: FormFieldRow) => ({
  mn: builtInField(row, 'mn')?.label ?? '',
  en: builtInField(row, 'en')?.label ?? '',
});

export const useFields = (type: RegistrationMembershipTypeId) => {
  const { t, i18n } = useTranslation('mto');
  const { data, isPending, error } = useRegistrationForms();
  const definition = formForMembership(type)?.sections ?? [];
  const general = t('application.general', 'General');
  const form = data?.registrationForms[type] ?? EMPTY_FORM;
  const sections = registrationSections(type, definition, i18n.language, general, form, true);

  const source: RowSource = {
    type,
    form,
    asked: askedFields(sections),
    builtIn: registrationSections(type, definition, i18n.language, general).flatMap(
      ({ groups }) => groups,
    ),
    editable: data?.canEditSettings ?? false,
    locks: {
      fee: t(
        'settings.forms.shownFee',
        'The registration fee depends on this answer, so the question stays shown.',
      ),
      dependents: t(
        'settings.forms.shownDependents',
        'Other questions depend on this answer, so the question stays shown.',
      ),
      branch: t(
        'settings.forms.shownBranch',
        'Branch association membership depends on this answer, so the question stays shown.',
      ),
    },
  };

  const tabs = sections
    .filter(({ groups }) => groups.length > 0)
    .map((tab) => ({
      key: tab.key,
      title: tab.title,
      sortable: source.editable && tab.groups.length > 1,
      groupable: source.editable && groupsAddable(tab.key),
      groups: tab.groups.map((group): FormFieldGroup => {
        const addable = questionsAddable(tab.key, group);
        const rows = groupRows(group, tab.key, source);

        return {
          membershipTypeId: type,
          key: group.key,
          tab: tab.key,
          title: group.title,
          path: `${tab.title} — ${group.title}`,
          addable,
          custom: addable && (form.customGroups ?? []).some(({ key }) => key === group.key),
          editable: source.editable,
          dependents: dependentsOf(
            source.asked,
            rows.map(({ key }) => key),
          ),
          rows,
        };
      }),
    }));

  return {
    tabs,
    sections,
    form,
    archived: archivedItems(form, i18n.language),
    full: form.custom.length >= CUSTOM_LIMIT,
    loading: isPending,
    error,
  };
};

export type FormFields = ReturnType<typeof useFields>;

export const editableGroups = ({ tabs }: FormFields) =>
  tabs
    .flatMap(({ groups }) => groups)
    .filter(({ addable }) => addable)
    .map(({ key, path }) => ({ key, label: path }));

export const useLogicCandidates = ({ sections, form }: FormFields, self?: string) => {
  const { t } = useTranslation('mto');

  return logicCandidates(askedFields(sections), form, self, {
    yes: t('settings.forms.yes', 'Yes'),
    no: t('settings.forms.no', 'No'),
  });
};

export const formDependents = ({ sections }: FormFields, keys: string[]) =>
  dependentsOf(askedFields(sections), keys);

export const heldAnswers = ({ sections }: FormFields, key: string) =>
  heldOptions(askedFields(sections), key);
