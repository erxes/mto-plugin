import { randomUUID } from 'node:crypto';
import { arrayContains, isNull, or, sql } from 'drizzle-orm';
import { index, jsonb, text, timestamp, unique, uniqueIndex } from 'drizzle-orm/pg-core';
import { table } from '#/db/table.ts';
import type { BranchWebsiteProfileValue } from './website-profile.ts';

export const BRANCH_CATEGORIES = ['market', 'professional', 'province'] as const;
export const BRANCH_RIGHTS = ['full', 'limited'] as const;

export const BRANCH_NAME_INDEX = 'mto_branches_org_name_key';

export const branches = table(
  'branches',
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    orgId: text().notNull(),
    name: text().notNull(),
    category: text({ enum: BRANCH_CATEGORIES }).notNull(),
    rights: text({ enum: BRANCH_RIGHTS }).notNull(),
    email: text().notNull().default(''),
    leaderName: text().notNull().default(''),
    leaderPhone: text().notNull().default(''),
    contactName: text().notNull().default(''),
    contactPhone: text().notNull().default(''),
    website: text().notNull().default(''),
    managerUserIds: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    allowedMembershipTypeIds: text().array(),
    websiteProfile: jsonb().$type<BranchWebsiteProfileValue>(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index('mto_branches_org_created_idx').on(t.orgId, t.createdAt.desc(), t.id.desc()),
    unique('mto_branches_org_id_key').on(t.orgId, t.id),
    uniqueIndex(BRANCH_NAME_INDEX).on(t.orgId, sql`lower(${t.name})`),
  ],
);

export const branchAcceptsMembership = (membershipTypeId: string) =>
  or(
    isNull(branches.allowedMembershipTypeIds),
    arrayContains(branches.allowedMembershipTypeIds, [membershipTypeId]),
  );
