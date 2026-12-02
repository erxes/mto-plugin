import { useTranslation } from 'react-i18next';
import type { RegistrationMembershipTypeId } from '@/contacts/useContacts.ts';
import { type Field, formForMembership, type Section } from '@/registrationReview/forms/model.ts';
import {
  fixedSection,
  fixedTab,
  type RegistrationSection,
  registrationSections,
} from '@/registrationReview/forms/sections.ts';
import {
  type RegistrationForm,
  useRegistrationForms,
} from '@/registrationReview/forms/useRegistrationForms.ts';
import { EMPTY_FORM } from './constants.ts';
import { type FieldType, fieldTypeOf } from './fieldTypes.ts';
import { heldOptions, logicCandidates } from './formFieldSchema.ts';

const FEE_QUESTION = 'guideRegistrationOption';

export type FormFieldRow = {
  id: string;
  membershipTypeId: RegistrationMembershipTypeId;
  key: string;
  group: string;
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
  fixed: boolean;
  custom: boolean;
  editable: boolean;
  rows: FormFieldRow[];
};

type RowSource = {
  type: RegistrationMembershipTypeId;
  form: RegistrationForm;
  asked: Field[];
  builtIn: Section[];
  editable: boolean;
  locks: { fee: string; dependents: string };
};

const askedFields = (sections: RegistrationSection[]) =>
  sections
    .flatMap(({ groups }) => groups)
    .filter(({ repeat }) => !repeat)
    .flatMap(({ fields }) => fields)
    .filter(({ otherOf }) => otherOf === undefined);

const dependsOn = ({ showWhen, hideWhen }: Field, key: string) =>
  [showWhen, showWhen?.also, hideWhen].some((condition) => condition?.key === key);

const lockOf = (key: string, dependents: string[], locks: RowSource['locks']) => {
  if (key === FEE_QUESTION) return locks.fee;

  return dependents.length ? locks.dependents : undefined;
};

const groupRows = (group: Section, fixed: boolean, source: RowSource): FormFieldRow[] => {
  const asked = group.fields.filter(({ otherOf }) => otherOf === undefined);
  const siblings = asked.map(({ key }) => key);
  const builtIn = source.builtIn.find(({ key }) => key === group.key)?.fields ?? [];

  return asked.map((field) => {
    const custom = !fixed && source.form.custom.some(({ key }) => key === field.key);

    const dependents = fixed
      ? []
      : source.asked
          .filter((other) => other.key !== field.key && dependsOn(other, field.key))
          .map(({ label }) => label);

    return {
      id: `${source.type}:${group.key}:${field.key}`,
      membershipTypeId: source.type,
      key: field.key,
      group: group.key,
      siblings,
      label: field.label,
      type: fieldTypeOf(field),
      required: field.required,
      builtInRequired: builtIn.find(({ key }) => key === field.key)?.required ?? field.required,
      hidden: !fixed && source.form.fields[field.key]?.hidden === true,
      custom,
      editable: source.editable && !fixed,
      lock: fixed || custom ? undefined : lockOf(field.key, dependents, source.locks),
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
    },
  };

  const tabs = sections
    .filter(({ groups }) => groups.length > 0)
    .map((tab) => ({
      key: tab.key,
      title: tab.title,
      sortable: source.editable && !fixedTab(tab.key) && tab.groups.length > 1,
      groupable: source.editable && !fixedTab(tab.key),
      groups: tab.groups.map((group): FormFieldGroup => {
        const fixed = fixedSection(tab.key, group);

        return {
          membershipTypeId: type,
          key: group.key,
          tab: tab.key,
          title: group.title,
          path: `${tab.title} — ${group.title}`,
          fixed,
          custom: !fixed && (form.customGroups ?? []).some(({ key }) => key === group.key),
          editable: source.editable && !fixed,
          rows: groupRows(group, fixed, source),
        };
      }),
    }));

  return { tabs, sections, form, loading: isPending, error };
};

export type FormFields = ReturnType<typeof useFields>;

export const editableGroups = ({ tabs }: FormFields) =>
  tabs
    .flatMap(({ groups }) => groups)
    .filter(({ fixed }) => !fixed)
    .map(({ key, path }) => ({ key, label: path }));

export const useLogicCandidates = ({ sections, form }: FormFields, self?: string) => {
  const { t } = useTranslation('mto');

  return logicCandidates(askedFields(sections), form, self, {
    yes: t('settings.forms.yes', 'Yes'),
    no: t('settings.forms.no', 'No'),
  });
};

export const heldAnswers = ({ sections }: FormFields, key: string) =>
  heldOptions(askedFields(sections), key);
