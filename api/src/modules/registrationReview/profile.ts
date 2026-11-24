import { ORPCError } from '@orpc/server';
import { z } from 'zod';

const text = z.string().trim().max(1000).nullable().optional();
const image = z.string().trim().max(2048);

const address = z
  .string()
  .trim()
  .max(2048)
  .transform((value) =>
    value && !/^[a-z][a-z\d+.-]*:/i.test(value) && value.includes('.') ? `https://${value}` : value,
  )
  .refine((value) => {
    if (!value) return true;

    const url = URL.parse(value);

    return (
      url !== null &&
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      !url.username &&
      !url.password
    );
  }, 'Enter a public HTTP or HTTPS address')
  .nullable()
  .optional();

const Profile = z.strictObject({
  profileBusinessNameMn: text,
  profileBusinessNameEn: text,
  profilePhone: text,
  profileEmail: z
    .union([z.literal(''), z.email().max(254)])
    .nullable()
    .optional(),
  profileAddress: text,
  profileCertificateNo: text,
  profileWebsite: address,
  profileIsActive: z.boolean().nullable().optional(),
  profileIcon: image.nullable().optional(),
  profileCoverImages: z.array(image).max(20).nullable().optional(),
  instagram: address,
  facebook: address,
  website: address,
  wechat: text,
  other: address,
  profileInstagram: address,
  profileFacebook: address,
  profileWechat: text,
  profileOther: address,
});

export const profilePatch = (input: Record<string, unknown>) => {
  const parsed = Profile.safeParse(input);

  if (!parsed.success || !Object.keys(parsed.data).length) {
    throw new ORPCError('BAD_REQUEST', {
      message: parsed.error?.issues[0]?.message ?? 'Change at least one public profile field',
    });
  }

  return parsed.data;
};

const ImageField = z.union([image, z.null()]);
const CoverField = z.union([z.array(image).max(20), z.null()]);

const imagesIn = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && Boolean(entry.trim()))
    : typeof value === 'string' && value.trim()
      ? [value]
      : [];

export const assertProfileImages = (
  incoming: Record<string, unknown>,
  previous: Record<string, unknown>,
  uploads: Set<string>,
) => {
  for (const [key, schema] of [
    ['profileIcon', ImageField],
    ['profileCoverImages', CoverField],
  ] as const) {
    if (!Object.hasOwn(incoming, key)) continue;

    const current = incoming[key];

    if (!schema.safeParse(current).success && current !== previous[key]) {
      throw new ORPCError('BAD_REQUEST', { message: 'Choose valid registration profile images' });
    }

    const retained = new Set(imagesIn(previous[key]));

    if (
      imagesIn(current).some((reference) => !retained.has(reference) && !uploads.has(reference))
    ) {
      throw new ORPCError('BAD_REQUEST', {
        message: 'Upload new public profile images for this application',
      });
    }
  }
};
