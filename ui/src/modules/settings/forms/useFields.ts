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
import { archivedItems } from './archivedItems.ts';
import { branchKeys } from './formFieldBranches.ts';
import { customTypeOf, type FieldType, fieldTypeOf } from './fieldTypes.ts';
import { heldOptions, logicCandidates } from './formFieldSchema.ts';

const FEE_QUESTION = 'guideRegistrationOption';

export type FormFieldRow = {
  id: string;
  membershipTypeId: RegistrationMembershipTypeId;
  key: string;
  keys: string[];
  changeKey: string;
  group: string;
  limited: boolean;
  siblings: string[];
  label: string;
  type: FieldType;
  required: boolean;
  builtInRequired: boolean;
  builtInHidden: boolean;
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
  block: string | undefined;
  rows: FormFieldRow[];
};

type RowSource = {
  type: RegistrationMembershipTypeId;
  form: RegistrationForm;
  asked: Field[];
  builtIn: Section[];
  editable: boolean;
  locks: { fee: string; dependents: string; branch: string };
  blocks: { fee: string; branch: string };
};

const blockOf = (tab: string, keys: string[], blocks: RowSource['blocks']) => {
  if (tab === 'general') return blocks.branch;

  return keys.includes(FEE_QUESTION) ? blocks.fee : undefined;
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
    const builtInHidden = builtIn.find(({ key }) => key === field.key)?.hidden === true;
    const record = limited ? undefined : source.form.custom.find(({ key }) => key === field.key);
    const custom = record !== undefined;
    const keys = custom ? branchKeys(source.form, field.key) : [field.key];
    const dependents = group.repeat ? [] : dependentsOf(source.asked, keys);

    return {
      id: `${source.type}:${group.key}:${field.key}`,
      membershipTypeId: source.type,
      key: field.key,
      keys,
      changeKey,
      group: group.key,
      limited,
      siblings,
      label: field.label,
      type: record ? customTypeOf(record) : fieldTypeOf(field),
      required: field.required,
      builtInRequired: builtIn.find(({ key }) => key === field.key)?.required ?? field.required,
      builtInHidden,
      hidden: source.form.fields[changeKey]?.hidden ?? builtInHidden,
      custom,
      editable: source.editable,
      lock: custom ? undefined : lockOf(field.key, tab, dependents, source.locks),
      dependents,
    };
  });
};

const formGroup = (tab: RegistrationSection, group: Section, source: RowSource): FormFieldGroup => {
  const addable = questionsAddable(tab.key, group);
  const rows = groupRows(group, tab.key, source);
  const keys = rows.map(({ key }) => key);

  return {
    membershipTypeId: source.type,
    key: group.key,
    tab: tab.key,
    title: group.title,
    path: `${tab.title} — ${group.title}`,
    addable,
    custom: addable && (source.form.customGroups ?? []).some(({ key }) => key === group.key),
    editable: source.editable,
    dependents: dependentsOf(source.asked, keys),
    block: blockOf(tab.key, keys, source.blocks),
    rows,
  };
};

const formTabs = (sections: RegistrationSection[], source: RowSource) => {
  const customTabs = new Set((source.form.customTabs ?? []).map(({ key }) => key));

  return sections
    .filter(({ key, groups }) => groups.length > 0 || customTabs.has(key))
    .map((tab) => {
      const groups = tab.groups.map((group) => formGroup(tab, group, source));
      const keys = groups.flatMap(({ rows }) => rows.map(({ key }) => key));

      return {
        key: tab.key,
        title: tab.title,
        custom: customTabs.has(tab.key),
        sortable: source.editable && tab.groups.length > 1,
        groupable: source.editable && groupsAddable(tab.key),
        dependents: dependentsOf(source.asked, keys),
        block: blockOf(tab.key, keys, source.blocks),
        groups,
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

const builtInTab = (
  membershipTypeId: RegistrationMembershipTypeId,
  key: string,
  language: string,
  general: string,
) =>
  registrationSections(
    membershipTypeId,
    formForMembership(membershipTypeId)?.sections ?? [],
    language,
    general,
  ).find((tab) => tab.key === key)?.title ?? '';

export const builtInTabTitles = (
  membershipTypeId: RegistrationMembershipTypeId,
  key: string,
  general: { mn: string; en: string },
) => ({
  mn: builtInTab(membershipTypeId, key, 'mn', general.mn),
  en: builtInTab(membershipTypeId, key, 'en', general.en),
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
  const base = registrationSections(type, definition, i18n.language, general, undefined, true);

  const source: RowSource = {
    type,
    form,
    asked: askedFields(sections),
    builtIn: base.flatMap(({ groups }) => groups),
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
    blocks: {
      fee: t('settings.forms.removeFee', 'The registration fee depends on a question in it.'),
      branch: t(
        'settings.forms.removeBranch',
        'Branch association membership depends on its questions.',
      ),
    },
  };

  return {
    tabs: formTabs(sections, source),
    sections,
    form,
    archived: archivedItems(form, i18n.language, base),
    editable: source.editable,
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

export const heldAnswers = ({ sections }: FormFields, key: string, skip: string[] = []) =>
  heldOptions(
    askedFields(sections).filter((field) => !skip.includes(field.key)),
    key,
  );
