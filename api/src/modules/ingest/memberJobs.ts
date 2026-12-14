import { ORPCError } from '@orpc/server';
import { and, count, desc, eq, getTableColumns } from 'drizzle-orm';
import type { z } from 'zod';
import { withOrg } from '#/db/client.ts';
import { contacts } from '#/db/schema.ts';
import { applicationFile, applicationsOf } from '#/modules/jobOffers/applications.ts';
import { jobApplications, jobOffers } from '#/modules/jobOffers/schema.ts';
import { lockJobOfferSlugs, resolveJobOfferSlug } from '#/modules/jobOffers/slug.ts';
import type { Caller } from './calls.ts';
import { activeMemberCompany } from './membership.ts';
import type { CompanyJobInput } from './memberProtocol.ts';

const {
  orgId: _org,
  branchId: _branch,
  companyId: _company,
  ...columns
} = getTableColumns(jobOffers);

const companyOf = async (caller: Caller) => {
  const { contactType, contactId } = await activeMemberCompany(caller);

  if (contactType !== 'company')
    throw new ORPCError('FORBIDDEN', { message: 'Only member companies post job offers' });

  return contactId;
};

const salaryInOrder = (min: number | null | undefined, max: number | null | undefined) => {
  if (min != null && max != null && min > max)
    throw new ORPCError('BAD_REQUEST', {
      message: 'Salary from must not be greater than salary to',
    });
};

const ownOffer = (companyId: string, id: string) =>
  and(eq(jobOffers.id, id), eq(jobOffers.companyId, companyId));

export const companyJobs = async (caller: Caller) => {
  const companyId = await companyOf(caller);

  return withOrg(caller.orgId, (tx) =>
    tx
      .select({ ...columns, applicationCount: count(jobApplications.id) })
      .from(jobOffers)
      .leftJoin(jobApplications, eq(jobApplications.jobOfferId, jobOffers.id))
      .where(eq(jobOffers.companyId, companyId))
      .groupBy(jobOffers.id)
      .orderBy(desc(jobOffers.createdAt), desc(jobOffers.id)),
  );
};

export const createCompanyJob = async (caller: Caller, input: z.infer<typeof CompanyJobInput>) => {
  const companyId = await companyOf(caller);

  salaryInOrder(input.salaryMin, input.salaryMax);

  return withOrg(caller.orgId, async (tx) => {
    await lockJobOfferSlugs(tx, caller.orgId);

    const [company] = await tx
      .select({ name: contacts.name })
      .from(contacts)
      .where(and(eq(contacts.contactType, 'company'), eq(contacts.contactId, companyId)));

    const [made] = await tx
      .insert(jobOffers)
      .values({
        ...input,
        companyName: input.companyName || company?.name || '',
        orgId: caller.orgId,
        companyId,
        slug: await resolveJobOfferSlug(tx, input.title),
        publishedAt: input.status === 'published' ? new Date() : null,
      })
      .returning(columns);

    if (!made) throw new ORPCError('INTERNAL_SERVER_ERROR');

    return made;
  });
};

export const updateCompanyJob = async (
  caller: Caller,
  id: string,
  input: Partial<z.infer<typeof CompanyJobInput>>,
) => {
  const companyId = await companyOf(caller);

  return withOrg(caller.orgId, async (tx) => {
    const [existing] = await tx
      .select(columns)
      .from(jobOffers)
      .where(ownOffer(companyId, id))
      .for('update');

    if (!existing) throw new ORPCError('NOT_FOUND', { message: 'Job offer not found' });

    salaryInOrder(
      input.salaryMin === undefined ? existing.salaryMin : input.salaryMin,
      input.salaryMax === undefined ? existing.salaryMax : input.salaryMax,
    );

    const [changed] = await tx
      .update(jobOffers)
      .set({
        ...input,
        publishedAt: existing.publishedAt ?? (input.status === 'published' ? new Date() : null),
      })
      .where(ownOffer(companyId, id))
      .returning(columns);

    if (!changed) throw new ORPCError('NOT_FOUND', { message: 'Job offer not found' });

    return changed;
  });
};

export const removeCompanyJob = async (caller: Caller, id: string) => {
  const companyId = await companyOf(caller);

  const removed = await withOrg(caller.orgId, (tx) =>
    tx.delete(jobOffers).where(ownOffer(companyId, id)).returning({ id: jobOffers.id }),
  );

  if (!removed.length) throw new ORPCError('NOT_FOUND', { message: 'Job offer not found' });

  return { id };
};

export const companyJobApplications = async (caller: Caller, id: string) => {
  const companyId = await companyOf(caller);

  const applications = await withOrg(caller.orgId, async (tx) => {
    const [offer] = await tx
      .select({ id: jobOffers.id })
      .from(jobOffers)
      .where(ownOffer(companyId, id));

    if (!offer) throw new ORPCError('NOT_FOUND', { message: 'Job offer not found' });

    return applicationsOf(tx, id);
  });

  return Promise.all(
    applications.map(async ({ fileIds, ...application }) => ({
      ...application,
      files: await Promise.all(
        fileIds.map(async (fileId) => ({
          id: fileId,
          ...(await applicationFile(caller.orgId, fileId).catch(() => ({ name: '', url: null }))),
        })),
      ),
    })),
  );
};
