import { ORPCError } from '@orpc/server';
import { and, desc, eq, gte, ilike, isNull, or, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { withOrg } from '#/db/client.ts';
import { JOB_OFFER_EMPLOYMENT_TYPES, jobOffers } from '#/modules/jobOffers/schema.ts';
import {
  pageInput,
  pageOf,
  pageOutput,
  queryBoolean,
  read,
  recordId,
  searchPattern,
  searchValue,
} from './contracts.ts';
import { imageUrl, publicImages } from './media.ts';

const Job = createSelectSchema(jobOffers).omit({
  orgId: true,
  status: true,
  branchId: true,
  companyId: true,
  createdAt: true,
  updatedAt: true,
});

const {
  id,
  title,
  slug,
  status,
  companyName,
  companyLogo,
  location,
  employmentType,
  salaryMin,
  salaryMax,
  salaryCurrency,
  salaryNegotiable,
  deadline,
  summary,
  description,
  responsibilities,
  requirements,
  benefits,
  contactEmail,
  contactPhone,
  publishedAt,
  createdAt,
} = jobOffers;

const columns = {
  id,
  title,
  slug,
  companyName,
  companyLogo,
  location,
  employmentType,
  salaryMin,
  salaryMax,
  salaryCurrency,
  salaryNegotiable,
  deadline,
  summary,
  description,
  responsibilities,
  requirements,
  benefits,
  contactEmail,
  contactPhone,
  publishedAt,
};

const publicJob = eq(status, 'published');
const publication = sql`coalesce(${publishedAt}, ${createdAt})`;

export const jobs = read
  .route({ method: 'GET', path: '/jobs' })
  .input(
    pageInput.extend({
      employmentType: z.enum(JOB_OFFER_EMPLOYMENT_TYPES).optional(),
      onlyOpen: queryBoolean,
      searchValue,
    }),
  )
  .output(pageOutput(Job))
  .handler(async ({ input, context: { orgId } }) => {
    const pattern = searchPattern(input.searchValue);

    const rows = await withOrg(orgId, (tx) =>
      tx
        .select(columns)
        .from(jobOffers)
        .where(
          and(
            publicJob,
            input.employmentType ? eq(employmentType, input.employmentType) : undefined,
            input.onlyOpen
              ? or(
                  isNull(deadline),
                  gte(deadline, sql`(now() at time zone 'Asia/Ulaanbaatar')::date`),
                )
              : undefined,
            pattern
              ? or(ilike(title, pattern), ilike(companyName, pattern), ilike(location, pattern))
              : undefined,
            input.cursor
              ? sql`(${publication}, ${id}) < (select ${publication}, id from ${jobOffers} where id = ${input.cursor} and ${publicJob})`
              : undefined,
          ),
        )
        .orderBy(desc(publication), desc(id))
        .limit(input.limit + 1),
    );

    const { items, nextCursor } = pageOf(rows, input.limit);

    return { items: await publicImages(orgId, items, 'companyLogo'), nextCursor };
  });

export const job = read
  .route({ method: 'GET', path: '/jobs/{id}' })
  .input(z.object({ id: recordId }))
  .output(Job)
  .handler(async ({ input, context: { orgId } }) => {
    const [row] = await withOrg(orgId, (tx) =>
      tx
        .select(columns)
        .from(jobOffers)
        .where(and(publicJob, or(eq(id, input.id), eq(slug, input.id.toLowerCase()))))
        .orderBy(desc(eq(id, input.id)))
        .limit(1),
    );

    if (!row) throw new ORPCError('NOT_FOUND', { message: 'Job offer not found' });

    return { ...row, companyLogo: await imageUrl(orgId, row.companyLogo) };
  });
