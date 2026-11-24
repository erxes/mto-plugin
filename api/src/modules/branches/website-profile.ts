import { z } from 'zod';

const publicUrl = z
  .string()
  .trim()
  .max(4096)
  .refine((value) => {
    const url = URL.parse(value);

    return (
      url !== null &&
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      !url.username &&
      !url.password
    );
  }, 'Enter a public HTTP or HTTPS URL');

const optionalUrl = publicUrl.nullish();
const document = z.object({ title: z.string().trim().min(1).max(500), file: publicUrl });
const documents = z.array(document).max(100).nullish();

export const BranchWebsiteProfile = z.object({
  createdAt: z.iso.datetime({ offset: true }).nullish(),
  modifiedAt: z.iso.datetime({ offset: true }).nullish(),
  logo: optionalUrl,
  cover: optionalUrl,
  foundDate: z.union([z.iso.date(), z.iso.datetime({ offset: true })]).nullish(),
  socialLinks: z
    .object({
      facebook: optionalUrl,
      instagram: optionalUrl,
      twitter: optionalUrl,
      linkedin: optionalUrl,
      youtube: optionalUrl,
    })
    .nullish(),
  introductions: documents,
  reports: documents,
  plans: documents,
  awards: documents,
  exhibitions: documents,
});

export type BranchWebsiteProfileValue = z.infer<typeof BranchWebsiteProfile>;
