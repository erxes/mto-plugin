import type { BranchWebsiteProfileValue } from '#/modules/branches/website-profile.ts';
import { publicFileUrls } from './media.ts';

const rasterImages = new Set([
  'image/avif',
  'image/bmp',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const contentType = (value: string) => value.split(';', 1)[0]?.trim().toLowerCase() ?? '';
const isImage = (value: string) => rasterImages.has(contentType(value));
const isPdf = (value: string) => contentType(value) === 'application/pdf';

export const publicBranchProfiles = <
  Row extends { websiteProfile: BranchWebsiteProfileValue | null },
>(
  orgId: string,
  rows: Row[],
) => {
  const urlFor = publicFileUrls(orgId);

  const image = async (value: string | null | undefined) =>
    value == null ? value : (await urlFor(value, isImage)) || null;

  const documents = async (items: BranchWebsiteProfileValue['reports']) => {
    if (items == null) return items;

    const resolved = await Promise.all(
      items.map(async (document) => ({ ...document, file: await urlFor(document.file, isPdf) })),
    );

    return resolved.filter(({ file }) => file);
  };

  return Promise.all(
    rows.map(async (row) => {
      const profile = row.websiteProfile;

      if (!profile) return row;

      const [logo, cover, introductions, reports, plans, awards, exhibitions] = await Promise.all([
        image(profile.logo),
        image(profile.cover),
        documents(profile.introductions),
        documents(profile.reports),
        documents(profile.plans),
        documents(profile.awards),
        documents(profile.exhibitions),
      ]);

      return {
        ...row,
        websiteProfile: {
          ...profile,
          logo,
          cover,
          introductions,
          reports,
          plans,
          awards,
          exhibitions,
        },
      };
    }),
  );
};
