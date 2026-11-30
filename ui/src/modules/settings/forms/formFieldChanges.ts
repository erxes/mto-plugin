import type { RegistrationForm } from '@/registrationReview/forms/useRegistrationForms.ts';
import type { CustomField } from './fieldTypes.ts';
import type { FormFieldRow } from './useFields.ts';

export type FormChange = (form: RegistrationForm) => RegistrationForm;

type FieldChange = RegistrationForm['fields'][string];

type BuiltInState = { mn: string; en: string; required: boolean; hidden: boolean } & Pick<
  FieldChange,
  'options' | 'showWhen' | 'hideWhen' | 'other'
>;

type BuiltInTarget = Pick<FormFieldRow, 'key' | 'builtInRequired'>;

const builtInState = (form: RegistrationForm, { key, builtInRequired }: BuiltInTarget) => {
  const change = form.fields[key];

  return {
    mn: change?.label?.mn ?? '',
    en: change?.label?.en ?? '',
    required: change?.required ?? builtInRequired,
    hidden: change?.hidden ?? false,
    options: change?.options,
    showWhen: change?.showWhen,
    hideWhen: change?.hideWhen,
    other: change?.other,
  };
};

const fieldChange = (
  { mn, en, required, hidden, options, showWhen, hideWhen, other }: BuiltInState,
  builtInRequired: boolean,
): FieldChange => ({
  ...(mn || en ? { label: { ...(mn ? { mn } : {}), ...(en ? { en } : {}) } } : {}),
  ...(required === builtInRequired ? {} : { required }),
  ...(hidden ? { hidden } : {}),
  ...(options ? { options } : {}),
  ...(showWhen === undefined ? {} : { showWhen }),
  ...(hideWhen === undefined ? {} : { hideWhen }),
  ...(other === undefined ? {} : { other }),
});

export const builtInChange =
  (target: BuiltInTarget, patch: Partial<BuiltInState>): FormChange =>
  (form) => {
    const change = fieldChange({ ...builtInState(form, target), ...patch }, target.builtInRequired);

    const fields = Object.fromEntries(
      Object.entries(form.fields).filter(([key]) => key !== target.key),
    );

    return {
      ...form,
      fields: Object.keys(change).length ? { ...fields, [target.key]: change } : fields,
    };
  };

const withoutKey = (order: RegistrationForm['order'], key: string) =>
  Object.fromEntries(
    Object.entries(order).flatMap(([group, keys]): [string, string[]][] => {
      const rest = keys.filter((name) => name !== key);

      return rest.length ? [[group, rest]] : [];
    }),
  );

export const customChange =
  (field: CustomField): FormChange =>
  (form) => {
    const previous = form.custom.find(({ key }) => key === field.key);

    const custom = previous
      ? form.custom.map((item) => (item.key === field.key ? field : item))
      : [...form.custom, field];

    if (previous?.group === field.group) return { ...form, custom };

    const order = withoutKey(form.order, field.key);
    const listed = order[field.group];

    return {
      ...form,
      custom,
      order: listed ? { ...order, [field.group]: [...listed, field.key] } : order,
    };
  };

export const requiredChange = (row: FormFieldRow, required: boolean): FormChange =>
  row.custom
    ? (form) => ({
        ...form,
        custom: form.custom.map((field) =>
          field.key === row.key ? { ...field, required } : field,
        ),
      })
    : builtInChange(row, { required });

export const removedChange =
  (key: string): FormChange =>
  (form) => ({
    ...form,
    custom: form.custom.filter((field) => field.key !== key),
    order: withoutKey(form.order, key),
  });
