import { useTranslation } from 'react-i18next';
import type { Field } from '@/registrationReview/forms/model.ts';
import type { RegistrationForm } from '@/registrationReview/forms/useRegistrationForms.ts';
import { LABEL_LIMIT } from './constants.ts';
import {
  type CustomField,
  customTypeOf,
  type FieldType,
  hasOptions,
  kindOf,
  YES_NO_OPTIONS,
} from './fieldTypes.ts';

export type FormFieldFollowUp = {
  key: string;
  mn: string;
  en: string;
  type: FieldType;
  required: boolean;
  options: FormFieldChoice[];
};

export type FormFieldChoice = { value: string; mn: string; en: string };

export type FormFieldOption = FormFieldChoice & { follow: FormFieldFollowUp[] };

export type FormFieldValues = {
  mn: string;
  en: string;
  required: boolean;
  shown: boolean;
  type: FieldType;
  group: string;
  options: FormFieldOption[];
  other: boolean;
  logic: { action: 'always' | 'show' | 'hide'; key: string; value: string };
};

export type LogicCandidate = {
  key: string;
  label: string;
  boolean: boolean;
  answers: { value: string; label: string }[];
};

export const EMPTY_VALUES: FormFieldValues = {
  mn: '',
  en: '',
  required: false,
  shown: true,
  type: 'text',
  group: '',
  options: [],
  other: false,
  logic: { action: 'always', key: '', value: '' },
};

const optionValuesOf = (field: CustomField): FormFieldChoice[] =>
  (field.options ?? []).map(({ value, label }) => ({ value, ...label }));

const followUpsOf = (custom: CustomField[], key: string, value: string): FormFieldFollowUp[] =>
  custom
    .filter(
      ({ showWhen, archivedAt }) =>
        !archivedAt && showWhen?.key === key && showWhen.value === value,
    )
    .map((field) => ({
      key: field.key,
      mn: field.label.mn,
      en: field.label.en,
      type: customTypeOf(field),
      required: field.required,
      options: optionValuesOf(field),
    }));

export const customValues = (field: CustomField, custom: CustomField[]): FormFieldValues => {
  const condition = field.showWhen ?? field.hideWhen;
  const branching = field.branching === true;

  return {
    ...EMPTY_VALUES,
    mn: field.label.mn,
    en: field.label.en,
    required: field.required,
    type: customTypeOf(field),
    group: field.group,
    options: optionValuesOf(field).map((option) => ({
      ...option,
      follow: branching ? followUpsOf(custom, field.key, option.value) : [],
    })),
    other: field.other ?? false,
    logic: {
      action: field.showWhen ? 'show' : field.hideWhen ? 'hide' : 'always',
      key: condition?.key ?? '',
      value: condition ? String(condition.value) : '',
    },
  };
};

export const optionValue = ({ value, mn }: FormFieldChoice) => value || mn.trim();

export const sharesValue = (options: FormFieldChoice[], index: number) => {
  const own = options[index];

  return (
    own !== undefined &&
    options.some((option, other) => other !== index && optionValue(option) === optionValue(own))
  );
};

export const customFieldOf = (
  values: FormFieldValues,
  key: string,
  candidates: LogicCandidate[],
): CustomField => {
  const { type, logic } = values;
  const candidate = candidates.find((item) => item.key === logic.key);

  const condition = {
    key: logic.key,
    value: candidate?.boolean ? logic.value === 'true' : logic.value,
  };

  const choices = values.options.map((option) => ({
    value: optionValue(option),
    label: { mn: option.mn.trim(), en: option.en.trim() },
  }));

  const options = type === 'yes_no' ? YES_NO_OPTIONS : choices;

  return {
    key,
    kind: kindOf(type),
    label: { mn: values.mn.trim(), en: values.en.trim() },
    required: values.required,
    ...(type === 'yes_no' || hasOptions(type) ? { options } : {}),
    ...(hasOptions(type) && values.other ? { other: true } : {}),
    ...(type === 'branching' ? { branching: true } : {}),
    ...(logic.action === 'show' ? { showWhen: condition } : {}),
    ...(logic.action === 'hide' ? { hideWhen: condition } : {}),
    group: values.group,
  };
};

export const logicCandidates = (
  asked: Field[],
  form: RegistrationForm,
  self: string | undefined,
  words: { yes: string; no: string },
): LogicCandidate[] =>
  asked
    .filter(
      ({ key, hidden }, index) =>
        key !== self &&
        (form.fields[key]?.hidden ?? hidden) !== true &&
        asked.findIndex((field) => field.key === key) === index,
    )
    .flatMap(({ key, label, kind, options }): LogicCandidate[] => {
      if (kind === 'boolean') {
        const answers = [
          { value: 'true', label: words.yes },
          { value: 'false', label: words.no },
        ];

        return [{ key, label, boolean: true, answers }];
      }

      const answers = (options ?? [])
        .filter(({ value }) => value !== '')
        .map((option) => ({ value: option.value, label: option.label }));

      return answers.length ? [{ key, label, boolean: false, answers }] : [];
    });

export const heldOptions = (asked: Field[], key: string) =>
  asked
    .filter((field) => field.key !== key)
    .flatMap(({ showWhen, hideWhen }) => [showWhen, showWhen?.also, hideWhen])
    .flatMap((condition) =>
      condition?.key === key && typeof condition.value === 'string' ? [condition.value] : [],
    );

export const newCustomKey = (form: RegistrationForm): string => {
  const key = `custom_${crypto.randomUUID().slice(0, 8)}`;

  return form.custom.some((field) => field.key === key) ? newCustomKey(form) : key;
};

export const newCustomGroupKey = (form: RegistrationForm): string => {
  const key = `group_${crypto.randomUUID().slice(0, 8)}`;

  return form.customGroups?.some((group) => group.key === key) ? newCustomGroupKey(form) : key;
};

export const newCustomTabKey = (form: RegistrationForm): string => {
  const key = `tab_${crypto.randomUUID().slice(0, 8)}`;

  return form.customTabs?.some((tab) => tab.key === key) ? newCustomTabKey(form) : key;
};

export const useLabelRule = () => {
  const { t } = useTranslation('mto');

  return (required: boolean) => ({
    validate: (value: string) => {
      const { length } = value.trim();

      if (required && length === 0) return t('settings.forms.labelRequired', 'Enter a label');

      return (
        length <= LABEL_LIMIT ||
        t('settings.forms.labelTooLong', 'A label can have at most {{limit}} characters', {
          limit: LABEL_LIMIT,
        })
      );
    },
  });
};
