import { randomUUID } from 'node:crypto';
import {
  boolean,
  date,
  doublePrecision,
  foreignKey,
  index,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { table } from '#/db/table.ts';

export const JOB_OFFER_STATUSES = ['draft', 'published'] as const;

export const JOB_OFFER_EMPLOYMENT_TYPES = [
  'full_time',
  'part_time',
  'contract',
  'internship',
  'temporary',
] as const;

export const jobOffers = table(
  'job_offers',
  {
    id: text().primaryKey().$defaultFn(randomUUID),
    orgId: text().notNull(),
    title: text().notNull(),
    slug: text().notNull(),
    status: text({ enum: JOB_OFFER_STATUSES }).notNull().default('draft'),
    companyName: text().notNull().default(''),
    companyLogo: text().notNull().default(''),
    location: text().notNull().default(''),
    employmentType: text({ enum: JOB_OFFER_EMPLOYMENT_TYPES }).notNull().default('full_time'),
    salaryMin: doublePrecision(),
    salaryMax: doublePrecision(),
    salaryCurrency: text().notNull().default('MNT'),
    salaryNegotiable: boolean().notNull().default(false),
    deadline: date(),
    summary: text().notNull().default(''),
    description: text().notNull().default(''),
    responsibilities: text().array().notNull().default([]),
    requirements: text().array().notNull().default([]),
    benefits: text().array().notNull().default([]),
    contactEmail: text().notNull().default(''),
    contactPhone: text().notNull().default(''),
    branchId: text(),
    companyId: text(),
    publishedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index('mto_job_offers_org_created_idx').on(t.orgId, t.createdAt.desc(), t.id.desc()),
    uniqueIndex('mto_job_offers_org_slug_key').on(t.orgId, t.slug),
    index('mto_job_offers_org_branch_idx').on(t.orgId, t.branchId),
    index('mto_job_offers_org_company_idx').on(t.orgId, t.companyId),
  ],
);

export const jobApplications = table(
  'job_applications',
  {
    id: text().primaryKey().$defaultFn(randomUUID),
    orgId: text().notNull(),
    jobOfferId: text().notNull(),
    customerId: text().notNull(),
    registrationId: text().notNull(),
    name: text().notNull(),
    email: text().notNull().default(''),
    phone: text().notNull().default(''),
    message: text().notNull().default(''),
    fileIds: text().array().notNull().default([]),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: 'mto_job_applications_job_offer_fk',
      columns: [t.jobOfferId],
      foreignColumns: [jobOffers.id],
    }).onDelete('cascade'),
    uniqueIndex('mto_job_applications_offer_customer_key').on(t.orgId, t.jobOfferId, t.customerId),
    index('mto_job_applications_org_offer_created_idx').on(
      t.orgId,
      t.jobOfferId,
      t.createdAt.desc(),
    ),
  ],
);
