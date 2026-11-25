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
import { PERMISSIONS } from '#/core.ts';
import { reads, writes } from '#/orpc.ts';
import { JOB_OFFER_EMPLOYMENT_TYPES, JOB_OFFER_STATUSES, jobOffers } from './schema.ts';
import { lockJobOfferSlugs, resolveJobOfferSlug, SLUG_MAX_LENGTH } from './slug.ts';

const { orgId, ...columns } = getTableColumns(jobOffers);

const JobOffer = createSelectSchema(jobOffers).omit({ orgId: true });
const Text = z.string().trim().max(200).optional();
const Amount = z.number().nonnegative().nullable().optional();

const Lines = z
  .array(z.string().trim().max(2000))
  .max(100)
  .transform((lines) => lines.filter(Boolean))
  .optional();

const Fields = z.object({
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

const list = reads(PERMISSIONS.jobOffers.view)
  .route({
    method: 'GET',
    summary: 'List job offers, newest first, by title, company or location',
  })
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
    );

    const rows = await tx
      .select(columns)
      .from(jobOffers)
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

const get = reads(PERMISSIONS.jobOffers.view)
  .route({ method: 'GET', summary: 'Get one job offer by id' })
  .input(z.object({ id: z.string() }))
  .output(JobOffer)
  .handler(async ({ input, context: { tx } }) => {
    const [jobOffer] = await tx.select(columns).from(jobOffers).where(eq(jobOffers.id, input.id));

    if (!jobOffer) throw new ORPCError('NOT_FOUND', { message: 'No such job offer' });

    return jobOffer;
  });

const create = writes(PERMISSIONS.jobOffers.manage)
  .route({
    summary:
      'Create a job offer, salary in MNT unless another currency is given and deadline as YYYY-MM-DD; a missing slug comes from the title',
  })
  .input(Fields)
  .output(JobOffer)
  .handler(async ({ input, context: { tx, member } }) => {
    assertSalaryRange(input.salaryMin, input.salaryMax);
    await lockJobOfferSlugs(tx, member.orgId);
    const slug = await resolveJobOfferSlug(tx, input.title, input.slug);

    const [jobOffer] = await tx
      .insert(jobOffers)
      .values({
        ...input,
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

    return jobOffer;
  });

const update = writes(PERMISSIONS.jobOffers.manage)
  .route({
    summary:
      'Change the given fields of a job offer, with deadline as YYYY-MM-DD; publishing it for the first time sets its publish date',
  })
  .input(Fields.partial().extend({ id: z.string() }))
  .output(JobOffer)
  .handler(async ({ input: { id, ...fields }, context: { tx, member } }) => {
    if (fields.slug !== undefined) await lockJobOfferSlugs(tx, member.orgId);

    const [existing] = await tx
      .select(columns)
      .from(jobOffers)
      .where(eq(jobOffers.id, id))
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

    return jobOffer;
  });

const remove = writes(PERMISSIONS.jobOffers.manage)
  .route({ summary: 'Delete one job offer or up to 500 at once, for good; this cannot be undone' })
  .input(
    z.union([z.object({ id: z.string() }), z.object({ ids: z.array(z.string()).min(1).max(500) })]),
  )
  .output(z.object({ ids: z.array(z.string()) }))
  .handler(async ({ input, context: { tx, member } }) => {
    const ids = 'id' in input ? [input.id] : [...new Set(input.ids)];

    const removed = await tx
      .delete(jobOffers)
      .where(inArray(jobOffers.id, ids))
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

export const jobOfferProcedures = { list, get, create, update, remove };
