import { type Answers, type Field, type Section, withOtherAnswers } from './model.ts';
import type { RegistrationFormValue as RegistrationForm } from '#/modules/settings/forms.ts';
import data from './sections.json' with { type: 'json' };

type Group = { title: string; section?: string; keys: string[] };

type Layout = { key: string; title: string; groups: Group[] };

type FieldCopy = {
  sections?: Record<string, string>;
  tabs?: Record<string, string>;
  groups?: Record<string, string>;
  fields?: Record<string, string>;
  options?: Record<string, string[]>;
};

export type RegistrationSection = {
  key: string;
  title: string;
  groups: Section[];
};

const layouts: Record<string, Layout[]> = data.layouts;
const copyFor = (language: string) => data.copy[language.startsWith('mn') ? 'mn' : 'en'];

export const profileCopy = (language: string) => copyFor(language).profile;

const profileLabels: Record<string, string> = {
  profileIcon: 'logo',
  profileCoverImages: 'cover',
  profilePhone: 'phone',
  profileEmail: 'email',
  profileWebsite: 'website',
  profileAddress: 'address',
  profileIsActive: 'active',
  profileBusinessNameEn: 'businessNameEn',
  profileBusinessNameMn: 'businessNameMn',
  profileCertificateNo: 'certificateNo',
};

const profileGroups = [
  { key: 'imagesTitle', fields: ['profileIcon', 'profileCoverImages'] },
  {
    key: 'contactTitle',
    fields: ['profilePhone', 'profileEmail', 'profileWebsite', 'profileAddress', 'profileIsActive'],
  },
  {
    key: 'basicTitle',
    fields: ['profileBusinessNameEn', 'profileBusinessNameMn', 'profileCertificateNo'],
  },
];

const profileAliases: Record<string, string> = {
  instagram: 'profileInstagram',
  facebook: 'profileFacebook',
  wechat: 'profileWechat',
  other: 'profileOther',
};

const translated = (field: Field, copy: FieldCopy, profile: Record<string, string>): Field => {
  const label = profile[profileLabels[field.key] ?? ''] ?? copy.fields?.[field.key] ?? field.label;

  return {
    ...field,
    label: label.replace(/\s*\*$/, ''),
    options: field.options?.map((option, index) => ({
      ...option,
      label: copy.options?.[field.key]?.[index] ?? option.label,
    })),
  };
};

const localized = (source: Section, copy: FieldCopy, profile: Record<string, string>) => ({
  ...source,
  title: copy.sections?.[source.key] ?? source.title,
  fields: source.fields.map((field) => translated(field, copy, profile)),
});

const groupSections = (
  group: Group,
  source: Section[],
  copy: FieldCopy,
  profile: Record<string, string>,
): Section[] => {
  const whole = source.find((section) => section.key === group.section);

  if (whole?.key === 'profile')
    return profileGroups.map(({ key, fields }) => ({
      key,
      title: profile[key] ?? group.title,
      fields: fields.flatMap((name) => whole.fields.filter((field) => field.key === name)),
    }));

  if (whole) return [{ ...whole, title: copy.groups?.[whole.key] ?? group.title }];

  const key = group.keys[0] ?? group.title;

  return [
    {
      key,
      title: copy.groups?.[key] ?? group.title,
      fields: group.keys.flatMap((name) =>
        source
          .flatMap((section) => section.fields)
          .filter((field) => field.key === name)
          .map((field) => ({
            ...field,
            legacyKey:
              key === 'website' ? (profileAliases[name] ?? field.legacyKey) : field.legacyKey,
          }))
          .slice(0, 1),
      ),
    },
  ];
};

type FormLabel = { mn?: string; en?: string };

const labelFor = (label: FormLabel | undefined, language: string) =>
  (language.startsWith('mn') ? label?.mn : label?.en) || label?.mn;

const byOrder = (order: string[] = []) => {
  const position = (key: string) => (order.includes(key) ? order.indexOf(key) : order.length);

  return (a: { key: string }, b: { key: string }) => position(a.key) - position(b.key);
};

type FormOption = { value: string; label: FormLabel };

const optionsFor = (options: FormOption[] | undefined, language: string) =>
  options?.map((option) => ({
    value: option.value,
    label: labelFor(option.label, language) ?? option.label.mn ?? option.value,
  }));

const changedField = (
  field: Field,
  change: RegistrationForm['fields'][string] | undefined,
  language: string,
): Field => ({
  ...field,
  label: labelFor(change?.label, language) ?? field.label,
  required: change?.required ?? field.required,
  options: optionsFor(change?.options, language) ?? field.options,
  showWhen: change?.showWhen === undefined ? field.showWhen : (change.showWhen ?? undefined),
  hideWhen: change?.hideWhen === undefined ? field.hideWhen : (change.hideWhen ?? undefined),
  other: change?.other ?? field.other,
});

export const groupsAddable = (tab: string) => tab !== 'general' && tab !== 'profile';

export const questionsAddable = (tab: string, group: Section) =>
  groupsAddable(tab) && group.repeat !== true;

export const fieldChangeKey = (group: Pick<Section, 'key' | 'repeat'>, key: string) =>
  group.repeat ? `${group.key}.${key}` : key;

const changedGroup = (
  group: Section,
  form: RegistrationForm,
  language: string,
  hidden: boolean,
  addable: boolean,
): Section => {
  const fields = [
    ...group.fields.flatMap((field) => {
      const change = form.fields[fieldChangeKey(group, field.key)];

      if ((change?.hidden ?? field.hidden === true) && !hidden) return [];

      return [changedField(field, change, language)];
    }),
    ...form.custom
      .filter((field) => addable && field.group === group.key && !field.archivedAt)
      .map(({ key, kind, required, label, options, showWhen, hideWhen, other }) => ({
        key,
        kind,
        required,
        showWhen,
        hideWhen,
        other,
        label: labelFor(label, language) ?? label.mn,
        options: optionsFor(options, language),
      })),
  ];

  return {
    ...group,
    title: labelFor(form.groups?.[group.key]?.label, language) ?? group.title,
    fields: fields.toSorted(byOrder(form.order[group.key])),
  };
};

const customGroups = (tab: string, form: RegistrationForm | undefined, language: string) =>
  (form?.customGroups ?? [])
    .filter((group) => group.tab === tab && !group.archivedAt)
    .map(({ key, label }): Section => ({
      key,
      title: labelFor(label, language) ?? key,
      fields: [],
    }));

export const registrationSections = (
  type: string,
  sections: Section[],
  language: string,
  general: string,
  form?: RegistrationForm,
  hidden = false,
): RegistrationSection[] => {
  const bundle = copyFor(language);
  const entry = Object.entries(bundle.forms).find(([key]) => key === type)?.[1];

  const copy: FieldCopy = entry && typeof entry !== 'string' ? entry : {};
  const profile: Record<string, string> = bundle.profile;
  const source = sections.map((section) => localized(section, copy, profile));

  const changed = (tab: string) => (group: Section) =>
    form
      ? changedGroup(group, form, language, hidden, questionsAddable(tab, group))
      : { ...group, fields: group.fields.filter((field) => hidden || field.hidden !== true) };

  const titleOf = (key: string, title: string) =>
    labelFor(form?.tabs?.[key]?.label, language) ?? title;

  const tabs = [
    ...(layouts[type] ?? []).map((layout) => ({
      key: layout.key,
      title:
        copy.tabs?.[layout.key] ?? (layout.key === 'other' ? bundle.forms.otherTab : layout.title),
      groups: layout.groups.flatMap((group) => groupSections(group, source, copy, profile)),
    })),
    ...(form?.customTabs ?? [])
      .filter(({ archivedAt }) => !archivedAt)
      .map(({ key, label }) => ({ key, title: labelFor(label, language) ?? key, groups: [] })),
  ];

  const shownTab = ({ key }: { key: string }) => !form?.archivedTabs?.[key];
  const shownGroup = ({ key }: Section) => !form?.archivedGroups?.[key];

  return [
    {
      key: 'general',
      title: titleOf('general', general),
      groups: source
        .filter(({ key }) => key === 'branchAssociationAnswer')
        .filter(shownGroup)
        .map(changed('general')),
    },
    ...tabs
      .map((tab) => ({
        key: tab.key,
        title: titleOf(tab.key, tab.title),
        groups: [
          ...tab.groups.filter(shownGroup),
          ...(groupsAddable(tab.key) ? customGroups(tab.key, form, language) : []),
        ]
          .map(changed(tab.key))
          .filter((group) => hidden || group.repeat === true || group.fields.length > 0)
          .map((group) =>
            group.repeat
              ? group
              : {
                  ...group,
                  fields: withOtherAnswers(group.fields, {
                    option: bundle.forms.otherOption,
                    answer: bundle.forms.otherAnswer,
                  }),
                },
          )
          .toSorted(byOrder(form?.groupOrder?.[tab.key])),
      }))
      .filter(
        ({ groups }) =>
          !form ||
          hidden ||
          groups.some((group) => group.repeat === true || group.fields.length > 0),
      ),
  ]
    .filter(shownTab)
    .toSorted(byOrder(form?.tabOrder));
};

export const updateProfileAnswers = (
  previous: Answers,
  current: Answers,
  tabs: RegistrationSection[],
) =>
  Object.fromEntries(
    (tabs.find(({ key }) => key === 'profile')?.groups ?? [])
      .flatMap(({ fields }) => fields)
      .filter(({ key }) => current[key] !== previous[key])
      .map(({ key }) => [key, current[key] === '' ? null : current[key]]),
  );
