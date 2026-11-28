import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  primaryKey,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';
import { branches } from '#/modules/branches/schema.ts';
import { table } from '#/db/table.ts';
import { categories } from '#/modules/categories/schema.ts';

export const EVENT_STATUSES = ['draft', 'pending', 'published', 'rejected'] as const;
export const EVENT_VISIBILITIES = ['public', 'all_members', 'branch_members'] as const;

export const events = table(
  'events',
  {
    id: text().primaryKey().$defaultFn(randomUUID),
    orgId: text().notNull(),
    titleEn: text().notNull(),
    titleMn: text().notNull(),
    descriptionEn: text().notNull().default(''),
    descriptionMn: text().notNull().default(''),
    image: text().notNull().default(''),
    startDate: timestamp({ withTimezone: true }).notNull(),
    endDate: timestamp({ withTimezone: true }).notNull(),
    location: text().notNull().default(''),
    status: text({ enum: EVENT_STATUSES }).notNull().default('draft'),
    visibility: text({ enum: EVENT_VISIBILITIES }).notNull().default('public'),
    isActive: boolean().notNull().default(true),
    branchAssociationId: text(),
    createdBy: text().notNull(),
    reviewedBy: text(),
    reviewedAt: timestamp({ withTimezone: true }),
    rejectionReason: text().notNull().default(''),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique('mto_events_org_id_key').on(t.orgId, t.id),
    foreignKey({
      name: 'mto_events_org_branch_fk',
      columns: [t.orgId, t.branchAssociationId],
      foreignColumns: [branches.orgId, branches.id],
    }),
    check('mto_events_dates_check', sql`${t.endDate} >= ${t.startDate}`),
    index('mto_events_org_start_idx').on(t.orgId, t.startDate.desc(), t.id.desc()),
    index('mto_events_org_branch_idx').on(t.orgId, t.branchAssociationId),
  ],
);

export const eventCategories = table(
  'event_categories',
  {
    orgId: text().notNull(),
    eventId: text().notNull(),
    categoryId: text().notNull(),
  },
  (t) => [
    primaryKey({ name: 'mto_event_categories_pkey', columns: [t.orgId, t.eventId, t.categoryId] }),
    foreignKey({
      name: 'mto_event_categories_org_event_fk',
      columns: [t.orgId, t.eventId],
      foreignColumns: [events.orgId, events.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'mto_event_categories_org_category_fk',
      columns: [t.orgId, t.categoryId],
      foreignColumns: [categories.orgId, categories.id],
    }),
    index('mto_event_categories_org_category_idx').on(t.orgId, t.categoryId),
  ],
);

export const eventBranches = table(
  'event_branches',
  {
    orgId: text().notNull(),
    eventId: text().notNull(),
    branchId: text().notNull(),
    collaboratingAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    primaryKey({ name: 'mto_event_branches_pkey', columns: [t.orgId, t.eventId, t.branchId] }),
    foreignKey({
      name: 'mto_event_branches_org_event_fk',
      columns: [t.orgId, t.eventId],
      foreignColumns: [events.orgId, events.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'mto_event_branches_org_branch_fk',
      columns: [t.orgId, t.branchId],
      foreignColumns: [branches.orgId, branches.id],
    }).onDelete('cascade'),
    index('mto_event_branches_org_branch_idx').on(t.orgId, t.branchId),
  ],
);

export const eventCollaborations = table(
  'event_collaborations',
  {
    orgId: text().notNull(),
    eventId: text().notNull(),
    registrationId: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({
      name: 'mto_event_collaborations_pkey',
      columns: [t.orgId, t.eventId, t.registrationId],
    }),
    foreignKey({
      name: 'mto_event_collaborations_org_event_fk',
      columns: [t.orgId, t.eventId],
      foreignColumns: [events.orgId, events.id],
    }).onDelete('cascade'),
    index('mto_event_collaborations_org_registration_idx').on(t.orgId, t.registrationId),
  ],
);
