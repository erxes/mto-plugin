import { z } from 'zod';
import { config } from '#/config.ts';
import { publicFileUrls, webUrl } from './media.ts';

const fileReference = /^\/core\/v1\/files\/([\w-]+)\/download$/;
const images = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const coreOrigin = new URL(config.coreUrl).origin;
const corePublicOrigin = new URL(config.corePublicUrl).origin;
const coverLimit = 30;

export const MemberPictureSlot = z.union([
  z.literal('logo'),
  z.string().regex(/^cover-(?:[0-9]|[12][0-9])$/),
]);

export const memberImageReference = (input: unknown, fileIds: string[]): string | null => {
  if (typeof input !== 'string' || input.length > 4096) return null;

  const id = fileReference.exec(input)?.[1];

  if (id) return fileIds.includes(id) ? input : null;

  const url = webUrl(input);

  if (!url || url.origin === coreOrigin || url.origin === corePublicOrigin) return null;

  return url.href;
};

export const memberCoverReferences = (input: unknown, fileIds: string[]) =>
  Array.isArray(input)
    ? [
        ...new Set(
          input
            .slice(0, coverLimit)
            .map((value: unknown) => memberImageReference(value, fileIds))
            .filter((value) => value !== null),
        ),
      ]
    : [];

export const resolveMemberImage = (orgId: string, reference: string) =>
  publicFileUrls(orgId)(reference, (mime) => images.has(mime));

const platforms = ['website', 'facebook', 'instagram', 'wechat', 'other'] as const;

const formerLinkKeys = {
  website: 'profileWebsite',
  facebook: 'profileFacebook',
  instagram: 'profileInstagram',
  wechat: 'profileWechat',
  other: 'profileOther',
} satisfies Record<(typeof platforms)[number], string>;

export const MemberSocialLink = z.object({
  platform: z.enum(platforms),
  url: z.url({ protocol: /^https?$/ }),
});

const socialUrl = (input: unknown) => {
  if (typeof input !== 'string' || input.length > 4096) return null;

  const value = input.trim();
  const inputUrl = /^[\w+.-]+:/.test(value) ? value : `https://${value}`;
  const url = webUrl(inputUrl);

  return url?.hostname.includes('.') && !url.pathname.startsWith('/core/v1/files/')
    ? url.href
    : null;
};

export const memberSocialLinks = (answers: Record<string, unknown> | null) =>
  platforms.flatMap((platform) => {
    const supplied =
      answers && Object.hasOwn(answers, platform)
        ? answers[platform]
        : answers?.[formerLinkKeys[platform]];

    const url = socialUrl(supplied);

    return url ? [{ platform, url }] : [];
  });
