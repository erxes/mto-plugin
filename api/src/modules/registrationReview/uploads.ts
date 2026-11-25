import { randomUUID } from 'node:crypto';
import type { PluginJobDelivery } from '@erxes/core-contract';
import { passCoreError } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, asc, eq, gt, isNull, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { config } from '#/config.ts';
import { core, PERMISSIONS } from '#/core.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import { CONTACT_TYPES, contacts, websiteRegistrations as applications } from '#/db/schema.ts';
import { logger } from '#/logger.ts';
import {
  checkRegistrationUpload,
  MAX_FILE_BYTES,
  registrationFileKey,
  removeRegistrationFile,
  storeRegistrationFile,
} from '#/modules/registration/files.ts';
import { isContact } from '#/modules/sync/copies.ts';
import { callsCore } from '#/orpc.ts';
import { registrationReviews as reviews } from './schema.ts';
import { registrationStaffUploads as uploads } from './uploadSchema.ts';

const identifier = z.string().trim().min(1).max(200);

const UploadTarget = z.discriminatedUnion('purpose', [
  z.strictObject({
    purpose: z.literal('create'),
    contactType: z.enum(CONTACT_TYPES),
    contactId: identifier,
  }),
  z.strictObject({ purpose: z.enum(['answers', 'profile']), id: identifier }),
]);

export type UploadTarget = z.infer<typeof UploadTarget>;

export const uploadTargetColumns = (target: UploadTarget) => ({
  purpose: target.purpose,
  targetId: target.purpose === 'create' ? target.contactId : target.id,
  contactType: target.purpose === 'create' ? target.contactType : null,
});

const unavailable = () =>
  new ORPCError('NOT_FOUND', { message: 'Registration upload target not found' });

const assertTarget = async (tx: Tx, target: UploadTarget) => {
  if (target.purpose === 'create') {
    const [contact] = await tx
      .select({ id: contacts.contactId })
      .from(contacts)
      .where(isContact(target.contactType, target.contactId))
      .for('update');

    if (!contact) throw unavailable();

    const [application] = await tx
      .select({ id: applications.id })
      .from(applications)
      .where(
        and(
          eq(applications.contactType, target.contactType),
          eq(applications.contactId, target.contactId),
        ),
      );

    if (application)
      throw new ORPCError('CONFLICT', { message: 'This contact already has an application' });

    return;
  }

  const [application] = await tx
    .select()
    .from(applications)
    .where(eq(applications.id, target.id))
    .for('update');

  if (!application || application.archivedAt || application.status !== 'submitted')
    throw unavailable();

  const [review] = await tx
    .select({ approvedAt: reviews.adminApprovedAt, invoiceKey: reviews.joiningInvoiceKey })
    .from(reviews)
    .where(eq(reviews.id, target.id));

  if (
    target.purpose === 'answers' &&
    (!application.contactId || review?.approvedAt || review?.invoiceKey)
  ) {
    throw new ORPCError('CONFLICT', {
      message: 'Only submitted applications awaiting admin approval can accept documents',
    });
  }

  if (
    target.purpose === 'profile' &&
    (application.contactType !== 'company' || !review?.approvedAt)
  ) {
    throw new ORPCError('CONFLICT', {
      message: 'An approved organization application is required for profile uploads',
    });
  }
};

const reserveUpload = async (
  tx: Tx,
  orgId: string,
  userId: string,
  target: UploadTarget,
  input: { contentType: string; imageOnly: boolean },
) => {
  await assertTarget(tx, target);
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtext('mto-registration-uploads'), hashtext(${`${orgId}:${userId}`}))`,
  );

  const now = new Date();

  const count = await tx.$count(
    uploads,
    and(eq(uploads.userId, userId), gt(uploads.expiresAt, now)),
  );

  if (count >= 30)
    throw new ORPCError('BAD_REQUEST', {
      message: 'Finish or discard your pending registration uploads first',
    });

  const id = randomUUID();
  await tx.insert(uploads).values({
    id,
    orgId,
    userId,
    ...uploadTargetColumns(target),
    contentType: input.contentType,
    profileImage: input.imageOnly ? 'yes' : 'no',
    expiresAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
  });

  return id;
};

const updateStaged = async (
  tx: Tx,
  id: string,
  changes: { fileId: string } | { readyAt: Date },
) => {
  const [updated] = await tx
    .update(uploads)
    .set(changes)
    .where(and(eq(uploads.id, id), gt(uploads.expiresAt, new Date()), isNull(uploads.readyAt)))
    .returning({ id: uploads.id });

  if (!updated)
    throw new ORPCError('CONFLICT', {
      message: 'The registration upload expired. Upload the file again.',
    });
};

const previewFor = async (orgId: string, id: string) => {
  const details = await core
    .forOrg(orgId)
    .files.get({ id }, { signal: AbortSignal.timeout(5_000) })
    .catch((error: unknown) => {
      logger.warn({ err: error, fileId: id }, 'could not load registration file preview');

      return null;
    });

  const url = details?.downloadUrl ? URL.parse(details.downloadUrl, config.corePublicUrl) : null;

  return url && ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password
    ? url.href
    : null;
};

const uploadAttachment = callsCore(PERMISSIONS.registrations.manage)
  .route({
    summary:
      'Upload a document or image of up to 5 MB for a new or submitted application, kept for 2 hours until the application is saved',
  })
  .input(
    z.strictObject({
      target: UploadTarget,
      file: z.file().min(1).max(MAX_FILE_BYTES),
      imageOnly: z.boolean().optional(),
    }),
  )
  .output(z.object({ fileId: z.string(), key: z.string(), previewUrl: z.url().nullable() }))
  .handler(async ({ input: { target, file, imageOnly }, context: { member, inOrg } }) => {
    const { orgId, userId } = member;
    const profileImage = target.purpose === 'profile' || imageOnly === true;

    const data = checkRegistrationUpload(
      file.name,
      file.type,
      Buffer.from(await file.arrayBuffer()),
      profileImage,
    );

    const stage = await inOrg((tx) =>
      reserveUpload(tx, orgId, userId, target, {
        contentType: data.contentType,
        imageOnly: profileImage,
      }),
    );

    const expire = () =>
      inOrg((tx) => tx.update(uploads).set({ expiresAt: new Date() }).where(eq(uploads.id, stage)));

    const stored = await storeRegistrationFile(orgId, data, (fileId) =>
      inOrg((tx) => updateStaged(tx, stage, { fileId })),
    ).catch(async (error: unknown) => {
      await expire();

      throw error;
    });

    await inOrg(async (tx) => {
      await assertTarget(tx, target);
      await updateStaged(tx, stage, { readyAt: new Date() });
    }).catch(async (error: unknown) => {
      await expire();
      await stored.discard();

      throw error;
    });

    const fileId = stored.file.id;

    return {
      fileId,
      key: registrationFileKey(fileId),
      previewUrl: await previewFor(orgId, fileId),
    };
  });

const discardExpired = async (orgId: string, row: { id: string; fileId: string | null }) => {
  if (row.fileId) await removeRegistrationFile(orgId, row.fileId);

  await withOrg(orgId, (tx) =>
    tx.delete(uploads).where(and(eq(uploads.id, row.id), lte(uploads.expiresAt, new Date()))),
  );
};

const discardUpload = callsCore(PERMISSIONS.registrations.manage)
  .route({ summary: 'Delete a file the member uploaded for an application and has not saved yet' })
  .input(z.strictObject({ fileId: z.string().min(1).max(64) }))
  .output(z.object({ ok: z.literal(true) }))
  .handler(async ({ input, context: { member, inOrg } }) => {
    const [row] = await inOrg((tx) =>
      tx
        .update(uploads)
        .set({ expiresAt: new Date() })
        .where(and(eq(uploads.userId, member.userId), eq(uploads.fileId, input.fileId)))
        .returning({ id: uploads.id, fileId: uploads.fileId }),
    );

    if (row) await discardExpired(member.orgId, row).catch(passCoreError('files'));

    return { ok: true };
  });

const sweep = async (orgId: string, after: string | null): Promise<void> => {
  const rows = await withOrg(orgId, (tx) =>
    tx
      .select({ id: uploads.id, fileId: uploads.fileId })
      .from(uploads)
      .where(and(lte(uploads.expiresAt, new Date()), after ? gt(uploads.id, after) : undefined))
      .orderBy(asc(uploads.id))
      .limit(30),
  );

  await rows.reduce(
    (pending, row) =>
      pending.then(() =>
        discardExpired(orgId, row).catch((error: unknown) => {
          logger.warn(
            { err: error, orgId, uploadId: row.id },
            'could not remove expired registration upload',
          );
        }),
      ),
    Promise.resolve(),
  );

  const last = rows.at(-1);

  if (rows.length === 30 && last) await sweep(orgId, last.id);
};

export const runRegistrationUploadCleanup = ({ orgId }: PluginJobDelivery) => sweep(orgId, null);

export const registrationReviewUploads = { uploadAttachment, discardUpload };
