import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, desc, eq, getTableColumns, ilike, inArray, or, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import type { Tx } from '#/db/client.ts';
import { branches } from '#/modules/branches/schema.ts';
import { reads, readsCore, writes } from '#/orpc.ts';
import {
  branchForJobOffer,
  jobOfferAccess,
  jobOfferReadScope,
  jobOfferWriteBranches,
  jobOfferWriteScope,
  readPermissions,
  writePermissions,
} from './access.ts';
import { applicationFile, applicationsOf, JobApplication } from './applications.ts';
import { JOB_OFFER_EMPLOYMENT_TYPES, JOB_OFFER_STATUSES, jobOffers } from './schema.ts';
import { lockJobOfferSlugs, resolveJobOfferSlug, SLUG_MAX_LENGTH } from './slug.ts';

const { orgId, ...columns } = getTableColumns(jobOffers);

const JobOffer = createSelectSchema(jobOffers)
  .omit({ orgId: true })
  .extend({ branchName: z.string().nullable() });

const withBranchName = { ...columns, branchName: branches.name };

const offersWithBranch = (tx: Tx) =>
  tx.select(withBranchName).from(jobOffers).leftJoin(branches, eq(branches.id, jobOffers.branchId));

const Text = z.string().trim().max(200).optional();
const Amount = z.number().nonnegative().nullable().optional();

const Lines = z
  .array(z.string().trim().max(2000))
  .max(100)
  .transform((lines) => lines.filter(Boolean))
  .optional();

export const Fields = z.object({
  title: z.string().trim().min(1).max(200),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .max(SLUG_MAX_LENGTH)
    .regex(/^([a-z0-9]+(?:-[a-z0-9]+)*)?$/)
    .optional(),
  status: z.enum(JOB_OFFER_STATUSES).optional(),
  companyName: Text,
  companyLogo: z.string().trim().max(2048).optional(),
  location: Text,
  employmentType: z.enum(JOB_OFFER_EMPLOYMENT_TYPES).optional(),
  salaryMin: Amount,
  salaryMax: Amount,
  salaryCurrency: z
    .string()
    .trim()
    .toUpperCase()
    .max(12)
    .transform((value) => value || 'MNT')
    .optional(),
  salaryNegotiable: z.boolean().optional(),
  deadline: z.iso.date().nullable().optional(),
  summary: z.string().trim().max(2000).optional(),
  description: z.string().trim().max(20_000).optional(),
  responsibilities: Lines,
  requirements: Lines,
  benefits: Lines,
  contactEmail: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.union([z.literal(''), z.email()]))
    .optional(),
  contactPhone: z.string().trim().max(50).optional(),
});

const StaffFields = Fields.extend({
  branchId: z.string().trim().min(1).max(200).nullable().optional(),
});

const FILTER_FIELDS = {
  'subject.title': { type: 'text', expr: jobOffers.title },
  'subject.status': { type: 'select', expr: jobOffers.status },
  'subject.companyName': { type: 'text', expr: jobOffers.companyName },
  'subject.location': { type: 'text', expr: jobOffers.location },
  'subject.employmentType': { type: 'select', expr: jobOffers.employmentType },
  'subject.deadline': { type: 'date', expr: jobOffers.deadline, dateOnly: true },
} satisfies FilterFields;

const assertSalaryRange = (min: number | null | undefined, max: number | null | undefined) => {
  if (min != null && max != null && min > max) {
    throw new ORPCError('BAD_REQUEST', {
      message: 'Salary from must not be greater than salary to',
    });
  }
};

const list = reads(readPermissions)
  .route({ method: 'GET' })
  .input(
    z.object({
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
      cursor: z.string().optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }),
  )
  .output(
    z.object({
      items: z.array(JobOffer),
      nextCursor: z.string().nullable(),
      totalCount: z.number(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const after = input.cursor
      ? sql`(${jobOffers.createdAt}, ${jobOffers.id}) < (select created_at, id from ${jobOffers} where id = ${input.cursor})`
      : undefined;

    const search = input.search ? `%${escapeLike(input.search)}%` : undefined;

    const condition = and(
      search
        ? or(
            ilike(jobOffers.title, search),
            ilike(jobOffers.companyName, search),
            ilike(jobOffers.location, search),
          )
        : undefined,
      compileFilter(FILTER_FIELDS, input.filter, { me: member.userId }),
      jobOfferReadScope(tx, member),
    );

    const rows = await offersWithBranch(tx)
      .where(and(condition, after))
      .orderBy(desc(jobOffers.createdAt), desc(jobOffers.id))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit);

    return {
      items,
      nextCursor: rows.length > input.limit ? (items.at(-1)?.id ?? null) : null,
      totalCount: await tx.$count(jobOffers, condition),
    };
  });

const visibleOffer = async (
  tx: Parameters<typeof jobOfferReadScope>[0],
  member: Parameters<typeof jobOfferReadScope>[1],
  id: string,
) => {
  const [jobOffer] = await offersWithBranch(tx).where(
    and(eq(jobOffers.id, id), jobOfferReadScope(tx, member)),
  );

  if (!jobOffer) throw new ORPCError('NOT_FOUND', { message: 'No such job offer' });

  return jobOffer;
};

const access = reads(readPermissions)
  .route({ method: 'GET' })
  .input(z.object({}))
  .output(
    z.object({
      canManage: z.boolean(),
      canManageAll: z.boolean(),
      branches: z.array(z.object({ id: z.string(), name: z.string() })),
    }),
  )
  .handler(({ context: { tx, member } }) => jobOfferAccess(tx, member));

const get = reads(readPermissions)
  .route({ method: 'GET' })
  .input(z.object({ id: z.string() }))
  .output(JobOffer)
  .handler(({ input, context: { tx, member } }) => visibleOffer(tx, member, input.id));

const applications = reads(readPermissions)
  .route({ method: 'GET' })
  .input(z.object({ id: z.string() }))
  .output(z.array(JobApplication))
  .handler(async ({ input, context: { tx, member } }) => {
    await visibleOffer(tx, member, input.id);

    return applicationsOf(tx, input.id);
  });

const applicationAttachment = readsCore(readPermissions)
  .route({ method: 'GET' })
  .input(z.object({ id: z.string(), applicationId: z.string(), fileId: z.string() }))
  .output(z.object({ name: z.string(), url: z.url() }))
  .handler(async ({ input, context: { member, inOrg } }) => {
    const found = await inOrg(async (tx) => {
      await visibleOffer(tx, member, input.id);

      return (await applicationsOf(tx, input.id)).find(
        ({ id, fileIds }) => id === input.applicationId && fileIds.includes(input.fileId),
      );
    });

    if (!found) throw new ORPCError('NOT_FOUND', { message: 'Application file not found' });

    return applicationFile(member.orgId, input.fileId);
  });

const create = writes(writePermissions)
  .input(StaffFields)
  .output(JobOffer)
  .handler(async ({ input: { branchId: requested, ...input }, context: { tx, member } }) => {
    assertSalaryRange(input.salaryMin, input.salaryMax);
    const branchId = branchForJobOffer(await jobOfferWriteBranches(tx, member), requested ?? null);
    await lockJobOfferSlugs(tx, member.orgId);
    const slug = await resolveJobOfferSlug(tx, input.title, input.slug);

    const [jobOffer] = await tx
      .insert(jobOffers)
      .values({
        ...input,
        branchId,
        slug,
        orgId: member.orgId,
        publishedAt: input.status === 'published' ? new Date() : null,
      })
      .returning(columns);

    if (!jobOffer) throw new ORPCError('INTERNAL_SERVER_ERROR');

    await recordActivity(tx, member.userId, {
      record: 'job_offer',
      action: 'created',
      recordId: jobOffer.id,
      name: jobOffer.title,
      summary: 'Job offer created',
    });

    return visibleOffer(tx, member, jobOffer.id);
  });

const update = writes(writePermissions)
  .input(StaffFields.partial().extend({ id: z.string() }))
  .output(JobOffer)
  .handler(async ({ input: { id, ...fields }, context: { tx, member } }) => {
    if (fields.slug !== undefined) await lockJobOfferSlugs(tx, member.orgId);

    const branchIds = await jobOfferWriteBranches(tx, member);

    if (fields.branchId !== undefined)
      fields.branchId = branchForJobOffer(branchIds, fields.branchId);

    const [existing] = await tx
      .select(columns)
      .from(jobOffers)
      .where(and(eq(jobOffers.id, id), jobOfferWriteScope(branchIds)))
      .for('update');

    if (!existing) throw new ORPCError('NOT_FOUND', { message: 'No such job offer' });

    assertSalaryRange(
      fields.salaryMin === undefined ? existing.salaryMin : fields.salaryMin,
      fields.salaryMax === undefined ? existing.salaryMax : fields.salaryMax,
    );

    const slug =
      fields.slug === undefined || fields.slug === existing.slug
        ? existing.slug
        : await resolveJobOfferSlug(tx, fields.title ?? existing.title, fields.slug, id);

    const publishedAt = existing.publishedAt ?? (fields.status === 'published' ? new Date() : null);

    const [jobOffer] = await tx
      .update(jobOffers)
      .set({ ...fields, slug, publishedAt })
      .where(eq(jobOffers.id, id))
      .returning(columns);

    if (!jobOffer) throw new ORPCError('NOT_FOUND', { message: 'No such job offer' });

    await recordActivity(tx, member.userId, {
      record: 'job_offer',
      action: 'updated',
      recordId: jobOffer.id,
      name: jobOffer.title,
      summary: 'Job offer updated',
    });

    return visibleOffer(tx, member, jobOffer.id);
  });

const remove = writes(writePermissions)
  .input(
    z.union([z.object({ id: z.string() }), z.object({ ids: z.array(z.string()).min(1).max(500) })]),
  )
  .output(z.object({ ids: z.array(z.string()) }))
  .handler(async ({ input, context: { tx, member } }) => {
    const ids = 'id' in input ? [input.id] : [...new Set(input.ids)];

    const removed = await tx
      .delete(jobOffers)
      .where(
        and(
          inArray(jobOffers.id, ids),
          jobOfferWriteScope(await jobOfferWriteBranches(tx, member)),
        ),
      )
      .returning({ id: jobOffers.id, title: jobOffers.title });

    if (removed.length !== ids.length)
      throw new ORPCError('NOT_FOUND', { message: 'One or more records could not be found' });

    await Promise.all(
      removed.map((row) =>
        recordActivity(tx, member.userId, {
          record: 'job_offer',
          action: 'deleted',
          recordId: row.id,
          name: row.title,
          summary: 'Job offer deleted',
        }),
      ),
    );

    return { ids };
  });

export const jobOfferProcedures = {
  list,
  access,
  get,
  applications,
  applicationAttachment,
  create,
  update,
  remove,
};
