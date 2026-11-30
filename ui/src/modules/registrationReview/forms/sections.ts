import type { Answers, Field, Section } from './model.ts';
import data from './sections.json';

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

export const registrationSections = (
  type: string,
  sections: Section[],
  language: string,
  general: string,
): RegistrationSection[] => {
  const bundle = copyFor(language);
  const entry = Object.entries(bundle.forms).find(([key]) => key === type)?.[1];

  const copy: FieldCopy = entry && typeof entry !== 'string' ? entry : {};
  const profile: Record<string, string> = bundle.profile;
  const source = sections.map((section) => localized(section, copy, profile));

  return [
    {
      key: 'general',
      title: general,
      groups: source.filter(({ key }) => key === 'branchAssociationAnswer'),
    },
    ...(layouts[type] ?? []).map((layout) => ({
      key: layout.key,
      title:
        copy.tabs?.[layout.key] ?? (layout.key === 'other' ? bundle.forms.otherTab : layout.title),
      groups: layout.groups.flatMap((group) => groupSections(group, source, copy, profile)),
    })),
  ];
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
