import type { Branch } from './useBranches.ts';

export type WebsiteProfile = NonNullable<Branch['websiteProfile']>;

export type DocumentGroup = 'introductions' | 'reports' | 'plans' | 'awards' | 'exhibitions';

export type WebsiteDocument = NonNullable<WebsiteProfile[DocumentGroup]>[number];

export type SocialSite = keyof NonNullable<WebsiteProfile['socialLinks']>;

export const documentGroups: DocumentGroup[] = [
  'introductions',
  'reports',
  'plans',
  'awards',
  'exhibitions',
];

export const socialSites: SocialSite[] = [
  'facebook',
  'instagram',
  'twitter',
  'linkedin',
  'youtube',
];

const text = (entry: FormDataEntryValue | null) => (typeof entry === 'string' ? entry.trim() : '');

const changedText = (form: FormData, name: string, previous?: string | null) => {
  const key = `profile.${name}`;

  if (!form.has(key)) return undefined;

  const value = text(form.get(key));

  return value === (previous ?? '') ? undefined : value || null;
};

const documentsOf = (form: FormData, group: DocumentGroup, previous?: WebsiteDocument[] | null) => {
  const key = `profile.${group}`;

  if (!form.has(key)) return undefined;

  const files = form.getAll(`${key}.file`);

  const documents = form.getAll(`${key}.title`).map((title, index) => ({
    title: text(title),
    file: text(files[index] ?? null),
  }));

  const existing = previous ?? [];

  return documents.length === existing.length &&
    documents.every(
      ({ title, file }, index) =>
        title === existing[index]?.title && file === existing[index]?.file,
    )
    ? undefined
    : documents;
};

export const branchProfileOf = (form: FormData, previous?: WebsiteProfile | null) => {
  const changes: WebsiteProfile = {};

  for (const name of ['logo', 'cover'] as const) {
    const value = changedText(form, name, previous?.[name]);

    if (value !== undefined) changes[name] = value;
  }

  const date = changedText(form, 'foundDate', previous?.foundDate?.slice(0, 10));

  if (date !== undefined) changes.foundDate = date;

  const socialLinks: NonNullable<WebsiteProfile['socialLinks']> = {};

  for (const site of socialSites) {
    const value = changedText(form, site, previous?.socialLinks?.[site]);

    if (value !== undefined) socialLinks[site] = value;
  }

  if (Object.keys(socialLinks).length)
    changes.socialLinks = { ...previous?.socialLinks, ...socialLinks };

  for (const group of documentGroups) {
    const value = documentsOf(form, group, previous?.[group]);

    if (value !== undefined) changes[group] = value;
  }

  return Object.keys(changes).length ? { ...previous, ...changes } : undefined;
};
