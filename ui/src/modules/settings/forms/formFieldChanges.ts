import type { RegistrationForm } from '@/registrationReview/forms/useRegistrationForms.ts';
import type { CustomField } from './fieldTypes.ts';
import type { FormFieldRow } from './useFields.ts';

export type FormChange = (form: RegistrationForm) => RegistrationForm;

type FieldChange = RegistrationForm['fields'][string];

type BuiltInState = { mn: string; en: string; required: boolean; hidden: boolean } & Pick<
  FieldChange,
  'options' | 'showWhen' | 'hideWhen' | 'other'
>;

type BuiltInTarget = Pick<FormFieldRow, 'changeKey' | 'builtInRequired' | 'builtInHidden'>;

const builtInState = (
  form: RegistrationForm,
  { changeKey, builtInRequired, builtInHidden }: BuiltInTarget,
) => {
  const change = form.fields[changeKey];

  return {
    mn: change?.label?.mn ?? '',
    en: change?.label?.en ?? '',
    required: change?.required ?? builtInRequired,
    hidden: change?.hidden ?? builtInHidden,
    options: change?.options,
    showWhen: change?.showWhen,
    hideWhen: change?.hideWhen,
    other: change?.other,
  };
};

const fieldChange = (
  { mn, en, required, hidden, options, showWhen, hideWhen, other }: BuiltInState,
  { builtInRequired, builtInHidden }: Omit<BuiltInTarget, 'changeKey'>,
): FieldChange => ({
  ...(mn || en ? { label: { ...(mn ? { mn } : {}), ...(en ? { en } : {}) } } : {}),
  ...(required === builtInRequired ? {} : { required }),
  ...(hidden === builtInHidden ? {} : { hidden }),
  ...(options ? { options } : {}),
  ...(showWhen === undefined ? {} : { showWhen }),
  ...(hideWhen === undefined ? {} : { hideWhen }),
  ...(other === undefined ? {} : { other }),
});

export const builtInChange =
  (target: BuiltInTarget, patch: Partial<BuiltInState>): FormChange =>
  (form) => {
    const change = fieldChange({ ...builtInState(form, target), ...patch }, target);

    const fields = Object.fromEntries(
      Object.entries(form.fields).filter(([key]) => key !== target.changeKey),
    );

    return {
      ...form,
      fields: Object.keys(change).length ? { ...fields, [target.changeKey]: change } : fields,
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

export const hiddenChange =
  (rows: BuiltInTarget[]): FormChange =>
  (form) =>
    rows.reduce((next, row) => builtInChange(row, { hidden: true })(next), form);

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
  (keys: string[]): FormChange =>
  (form) => ({
    ...form,
    custom: form.custom.filter((field) => !keys.includes(field.key)),
    order: keys.reduce(withoutKey, form.order),
  });

const archived = <T extends { archivedAt?: string }>(item: T, archive: boolean): T => ({
  ...item,
  archivedAt: archive ? new Date().toISOString() : undefined,
});

export const archivedChange =
  (keys: string[], archive: boolean): FormChange =>
  (form) => ({
    ...form,
    custom: form.custom.map((field) =>
      keys.includes(field.key) ? archived(field, archive) : field,
    ),
  });

type CustomGroup = NonNullable<RegistrationForm['customGroups']>[number];

type CustomTab = NonNullable<RegistrationForm['customTabs']>[number];

type Label = { mn: string; en: string };

const labelChange = ({ mn, en }: Label) => ({ ...(mn ? { mn } : {}), ...(en ? { en } : {}) });

export const tabChange =
  (key: string, label: Label): FormChange =>
  (form) => {
    const tabs = Object.fromEntries(Object.entries(form.tabs ?? {}).filter(([tab]) => tab !== key));
    const next = labelChange(label);

    return { ...form, tabs: Object.keys(next).length ? { ...tabs, [key]: { label: next } } : tabs };
  };

export const customTabChange =
  (tab: CustomTab): FormChange =>
  (form) => {
    const previous = form.customTabs ?? [];

    return {
      ...form,
      customTabs: previous.some(({ key }) => key === tab.key)
        ? previous.map((item) => (item.key === tab.key ? tab : item))
        : [...previous, tab],
    };
  };

export const groupChange =
  (key: string, names: Label): FormChange =>
  (form) => {
    const groups = Object.fromEntries(
      Object.entries(form.groups ?? {}).filter(([group]) => group !== key),
    );

    const label = labelChange(names);

    return {
      ...form,
      groups: Object.keys(label).length ? { ...groups, [key]: { label } } : groups,
    };
  };

export const customGroupChange =
  (group: CustomGroup): FormChange =>
  (form) => {
    const previous = form.customGroups ?? [];

    return {
      ...form,
      customGroups: previous.some(({ key }) => key === group.key)
        ? previous.map((item) => (item.key === group.key ? group : item))
        : [...previous, group],
    };
  };

const stamped = (record: Record<string, string> | undefined, key: string, archive: boolean) => {
  const rest = Object.fromEntries(Object.entries(record ?? {}).filter(([item]) => item !== key));

  return archive ? { ...rest, [key]: new Date().toISOString() } : rest;
};

export const archivedGroupChange =
  (key: string, archive: boolean): FormChange =>
  (form) =>
    form.customGroups?.some((group) => group.key === key)
      ? {
          ...form,
          customGroups: form.customGroups.map((group) =>
            group.key === key ? archived(group, archive) : group,
          ),
        }
      : { ...form, archivedGroups: stamped(form.archivedGroups, key, archive) };

export const archivedTabChange =
  (key: string, archive: boolean): FormChange =>
  (form) =>
    form.customTabs?.some((tab) => tab.key === key)
      ? {
          ...form,
          customTabs: form.customTabs.map((tab) =>
            tab.key === key ? archived(tab, archive) : tab,
          ),
        }
      : { ...form, archivedTabs: stamped(form.archivedTabs, key, archive) };

export const removedGroupChange =
  (key: string): FormChange =>
  (form) => ({
    ...form,
    custom: form.custom.filter((field) => field.group !== key),
    customGroups: (form.customGroups ?? []).filter((group) => group.key !== key),
    order: Object.fromEntries(Object.entries(form.order).filter(([group]) => group !== key)),
    groupOrder: Object.fromEntries(
      Object.entries(form.groupOrder ?? {}).map(([tab, keys]) => [
        tab,
        keys.filter((group) => group !== key),
      ]),
    ),
  });

export const removedTabChange =
  (key: string): FormChange =>
  (form) => {
    const next = (form.customGroups ?? [])
      .filter((group) => group.tab === key)
      .reduce((current, group) => removedGroupChange(group.key)(current), form);

    return {
      ...next,
      customTabs: (next.customTabs ?? []).filter((tab) => tab.key !== key),
      tabs: Object.fromEntries(Object.entries(next.tabs ?? {}).filter(([tab]) => tab !== key)),
      tabOrder: (next.tabOrder ?? []).filter((tab) => tab !== key),
      groupOrder: Object.fromEntries(
        Object.entries(next.groupOrder ?? {}).filter(([tab]) => tab !== key),
      ),
    };
  };
