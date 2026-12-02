import {
  IconCalendarEvent,
  IconCheck,
  IconChevronDown,
  IconFile,
  IconFiles,
  IconSquareCheck,
  IconTextScan2,
  IconTextSize,
  type Icon,
} from '@tabler/icons-react';
import { oneOf } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import type { Field } from '@/registrationReview/forms/model.ts';
import type { RegistrationForm } from '@/registrationReview/forms/useRegistrationForms.ts';

export type CustomField = RegistrationForm['custom'][number];

export const FIELD_TYPES = [
  'text',
  'textarea',
  'date',
  'yes_no',
  'select',
  'checkbox_group',
  'file',
  'file_list',
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];

export const FIELD_TYPE_ICONS: Record<FieldType, Icon> = {
  text: IconTextSize,
  textarea: IconTextScan2,
  date: IconCalendarEvent,
  yes_no: IconCheck,
  select: IconChevronDown,
  checkbox_group: IconSquareCheck,
  file: IconFile,
  file_list: IconFiles,
};

export const YES_NO_OPTIONS = [
  { value: 'Тийм', label: { mn: 'Тийм', en: 'Yes' } },
  { value: 'Үгүй', label: { mn: 'Үгүй', en: 'No' } },
];

export const hasOptions = (type: FieldType) => type === 'select' || type === 'checkbox_group';

export const kindOf = (type: FieldType): CustomField['kind'] =>
  type === 'yes_no' ? 'select' : type;

export const customTypeOf = ({ kind, options, other }: CustomField): FieldType =>
  kind === 'select' &&
  !other &&
  options?.length === YES_NO_OPTIONS.length &&
  options.every(({ value }, index) => value === YES_NO_OPTIONS[index]?.value)
    ? 'yes_no'
    : kind;

export const fieldTypeOf = ({ kind, radio }: Pick<Field, 'kind' | 'radio'>): FieldType => {
  if (kind === 'boolean') return 'yes_no';

  if (kind === 'multiselect') return 'checkbox_group';

  if (kind === 'checkbox_group' && radio) return 'select';

  return oneOf(FIELD_TYPES, kind) ?? 'text';
};

export const useFieldTypeLabels = (): Record<FieldType, string> => {
  const { t } = useTranslation('mto');

  return {
    text: t('settings.forms.types.text', 'Text'),
    textarea: t('settings.forms.types.textarea', 'Long text'),
    date: t('settings.forms.types.date', 'Date'),
    yes_no: t('settings.forms.types.yesNo', 'Yes / No'),
    select: t('settings.forms.types.select', 'Single choice'),
    checkbox_group: t('settings.forms.types.checkboxGroup', 'Multiple choice'),
    file: t('settings.forms.types.file', 'File'),
    file_list: t('settings.forms.types.fileList', 'Several files'),
  };
};
