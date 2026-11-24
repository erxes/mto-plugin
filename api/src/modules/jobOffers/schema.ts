import { randomUUID } from 'node:crypto';
import {
  boolean,
  date,
  doublePrecision,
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
  ],
);
