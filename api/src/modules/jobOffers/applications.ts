import { passCoreError } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, desc, eq, gte, isNull, or, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { config } from '#/config.ts';
import { core } from '#/core.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import {
  checkRegistrationUpload,
  decode,
  storeRegistrationFile,
} from '#/modules/registration/files.ts';
import type { RegistrationCustomer } from '#/modules/registration/registrations.ts';
import { memberRegistration } from '#/modules/website/events.ts';
import { jobApplications, jobOffers } from './schema.ts';

const MAX_FILES = 5;

export const JobApplication = createSelectSchema(jobApplications).pick({
  id: true,
  jobOfferId: true,
  name: true,
  email: true,
  phone: true,
  message: true,
  fileIds: true,
  createdAt: true,
});

const {
  id,
  jobOfferId,
  name,
  email,
  phone,
  message,
  fileIds,
  createdAt,
  customerId: applicant,
} = jobApplications;

const columns = { id, jobOfferId, name, email, phone, message, fileIds, createdAt };

export const Apply = z.object({
  name: z.string().trim().min(1).max(200),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.union([z.literal(''), z.email()]))
    .default(''),
  phone: z.string().trim().max(50).default(''),
  message: z.string().trim().max(5000).default(''),
});

export const applicationsOf = (tx: Tx, offerId: string) =>
  tx
    .select(columns)
    .from(jobApplications)
    .where(eq(jobOfferId, offerId))
    .orderBy(desc(createdAt), desc(id));

export const applicationFile = async (orgId: string, fileId: string) => {
  const file = await core.forOrg(orgId).files.get({ id: fileId }).catch(passCoreError('files'));

  if (!file.downloadUrl) throw new ORPCError('NOT_FOUND', { message: 'The file has no download' });

  return { name: file.name, url: new URL(file.downloadUrl, config.corePublicUrl).href };
};

const openOffer = (tx: Tx, key: string) =>
  tx
    .select({ id: jobOffers.id })
    .from(jobOffers)
    .where(
      and(
        or(eq(jobOffers.id, key), eq(jobOffers.slug, key)),
        eq(jobOffers.status, 'published'),
        or(isNull(jobOffers.deadline), gte(jobOffers.deadline, sql`current_date`)),
      ),
    )
    .limit(1);

export const applyForJob = (
  { orgId, customerId }: RegistrationCustomer,
  key: string,
  input: z.infer<typeof Apply>,
) =>
  withOrg(orgId, async (tx) => {
    const registration = await memberRegistration(tx, customerId);

    if (registration?.contactType !== 'customer')
      throw new ORPCError('FORBIDDEN', { message: 'Only individual MTO members can apply' });

    const [offer] = await openOffer(tx, key);

    if (!offer) throw new ORPCError('NOT_FOUND', { message: 'Job offer not found' });

    const [sent] = await tx
      .insert(jobApplications)
      .values({
        ...input,
        orgId,
        jobOfferId: offer.id,
        customerId,
        registrationId: registration.id,
      })
      .onConflictDoNothing()
      .returning(columns);

    if (!sent) throw new ORPCError('CONFLICT', { message: 'You already applied for this job' });

    return sent;
  });

const ownApplication = (tx: Tx, customerId: string, key: string) =>
  tx
    .select({ id, fileIds })
    .from(jobApplications)
    .innerJoin(jobOffers, eq(jobOffers.id, jobOfferId))
    .where(and(eq(applicant, customerId), or(eq(jobOffers.id, key), eq(jobOffers.slug, key))))
    .limit(1);

export const attachApplicationFile = async (
  { orgId, customerId }: RegistrationCustomer,
  key: string,
  encodedName: string | undefined,
  type: string | undefined,
  rawBody: unknown,
) => {
  const input = checkRegistrationUpload(decode(encodedName ?? ''), type, rawBody);

  const room = async (tx: Tx, lock: boolean) => {
    const query = ownApplication(tx, customerId, key);
    const [application] = await (lock ? query.for('update', { of: jobApplications }) : query);

    if (!application) throw new ORPCError('NOT_FOUND', { message: 'Apply for the job first' });

    if (application.fileIds.length >= MAX_FILES)
      throw new ORPCError('BAD_REQUEST', { message: `Attach at most ${MAX_FILES} files` });

    return application;
  };

  await withOrg(orgId, (tx) => room(tx, false));

  const { file, discard } = await storeRegistrationFile(orgId, input);

  await withOrg(orgId, async (tx) => {
    const application = await room(tx, true);

    await tx
      .update(jobApplications)
      .set({ fileIds: sql`array_append(${fileIds}, ${file.id})` })
      .where(eq(id, application.id));
  }).catch(async (error: unknown) => {
    await discard();

    throw error;
  });

  return { id: file.id, name: file.name };
};

export const myApplications = (orgId: string, customerId: string) =>
  withOrg(orgId, (tx) =>
    tx
      .select({ jobOfferId, createdAt })
      .from(jobApplications)
      .where(eq(applicant, customerId))
      .orderBy(desc(createdAt)),
  );
