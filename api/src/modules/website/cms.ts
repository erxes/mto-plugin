import { ORPCError } from '@orpc/server';
import { and, asc, eq, gt, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { config } from '#/config.ts';
import { core } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { CMS_KINDS, CMS_SECTIONS, cmsDocuments } from './cmsSchema.ts';
import { pageInput, pageOf, pageOutput, read, recordId } from './contracts.ts';
import { webUrl } from './media.ts';

const CmsDocument = createSelectSchema(cmsDocuments, {
  document: z.record(z.string(), z.unknown()),
}).pick({ id: true, document: true });

export const cms = read
  .route({ method: 'GET', path: '/cms/{kind}' })
  .input(
    pageInput.extend({
      kind: z.enum(CMS_KINDS),
      section: z.enum(CMS_SECTIONS).default('main'),
      id: recordId.optional(),
      slug: z.string().trim().min(1).max(500).optional(),
    }),
  )
  .output(pageOutput(CmsDocument))
  .handler(async ({ input, context: { orgId } }) => {
    const { cursor, id, kind, limit, section, slug } = input;

    const rows = await withOrg(orgId, (tx) =>
      tx
        .select({ id: cmsDocuments.id, document: cmsDocuments.document })
        .from(cmsDocuments)
        .where(
          and(
            eq(cmsDocuments.section, section),
            eq(cmsDocuments.kind, kind),
            id ? eq(cmsDocuments.id, id) : undefined,
            slug ? eq(cmsDocuments.slug, slug) : undefined,
            cursor ? gt(cmsDocuments.id, cursor) : undefined,
          ),
        )
        .orderBy(asc(cmsDocuments.id))
        .limit(limit + 1),
    );

    return pageOf(rows, limit);
  });

export const cmsAsset = read
  .route({ method: 'GET', path: '/cms-assets/{section}/{postId}/{fileId}' })
  .input(
    z.object({
      section: z.enum(CMS_SECTIONS),
      postId: recordId,
      fileId: recordId.regex(/^[\w-]+$/),
    }),
  )
  .output(z.object({ url: z.url() }))
  .handler(async ({ input: { section, postId, fileId }, context: { orgId } }) => {
    const { id, document, kind, section: docSection } = cmsDocuments;

    const [post] = await withOrg(orgId, (tx) =>
      tx
        .select({ id })
        .from(cmsDocuments)
        .where(
          and(
            eq(docSection, section),
            eq(kind, 'posts'),
            eq(id, postId),
            sql`${document}->>'status' = 'published'`,
            sql`${document}->'mtoAssetIds' @> ${JSON.stringify([fileId])}::jsonb`,
          ),
        )
        .limit(1),
    );

    if (!post) throw new ORPCError('NOT_FOUND', { message: 'CMS file not found' });

    const file = await core
      .forOrg(orgId)
      .files.get({ id: fileId })
      .catch(() => null);

    const destination = file?.downloadUrl && webUrl(file.downloadUrl, config.corePublicUrl);

    if (!destination) throw new ORPCError('NOT_FOUND', { message: 'CMS file not found' });

    return { url: destination.href };
  });
