import { isNull, sql } from 'drizzle-orm';
import {
  foreignKey,
  index,
  jsonb,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { branches } from '#/modules/branches/schema.ts';
import { type FieldValues, table } from './table.ts';

export {
  branches,
  BRANCH_CATEGORIES,
  BRANCH_NAME_INDEX,
  BRANCH_RIGHTS,
} from '#/modules/branches/schema.ts';

export const CONTACT_TYPES = ['company', 'customer'] as const;

export const REGISTRATION_MEMBERSHIP_TYPE_IDS = {
  company: [
    'tour_operator',
    'tourist_camp',
    'hotel',
    'local_community',
    'travel_agent',
    'tourism_service_org',
  ],
  customer: ['tour_guide', 'teacher', 'tourist_transport_driver'],
} as const;

export const contacts = table(
  'contacts',
  {
    orgId: text().notNull(),
    contactType: text({ enum: CONTACT_TYPES }).notNull(),
    contactId: text().notNull(),
    membershipTypeId: text({
      enum: [
        ...REGISTRATION_MEMBERSHIP_TYPE_IDS.company,
        ...REGISTRATION_MEMBERSHIP_TYPE_IDS.customer,
      ],
    }).notNull(),
    name: text().notNull().default(''),
    email: text(),
    phone: text(),
    syncedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    branchId: text().references(() => branches.id, { onDelete: 'set null' }),
    createdBy: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    primaryKey({ columns: [t.orgId, t.contactType, t.contactId], name: 'mto_contacts_pkey' }),
    index('mto_contacts_org_type_created_idx').on(
      t.orgId,
      t.contactType,
      t.createdAt.desc(),
      t.contactId.desc(),
    ),
    index('mto_contacts_branch_idx').on(t.branchId),
  ],
);

export const websiteRegistrations = table(
  'website_registrations',
  {
    id: text().primaryKey(),
    orgId: text().notNull(),
    customerId: text(),
    contactType: text({ enum: CONTACT_TYPES }).notNull(),
    membershipTypeId: text({ enum: contacts.membershipTypeId.enumValues }).notNull(),
    contactId: text(),
    companyName: text(),
    firstName: text(),
    lastName: text(),
    status: text({ enum: ['draft', 'submitted'] })
      .notNull()
      .default('draft'),
    answers: jsonb().$type<Record<string, unknown>>(),
    customFields: jsonb()
      .$type<FieldValues>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    branchIds: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    fileIds: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
    archivedAt: timestamp({ withTimezone: true }),
    archivedContactId: text(),
  },
  (t) => [
    uniqueIndex('mto_website_registrations_customer_key')
      .on(t.orgId, t.customerId)
      .where(isNull(t.archivedAt)),
    uniqueIndex('mto_website_registrations_contact_key').on(t.orgId, t.contactType, t.contactId),
    foreignKey({
      name: 'mto_website_registrations_contact_fkey',
      columns: [t.orgId, t.contactType, t.contactId],
      foreignColumns: [contacts.orgId, contacts.contactType, contacts.contactId],
    })
      .onUpdate('cascade')
      .onDelete('restrict'),
  ],
);

export { categories } from '#/modules/categories/schema.ts';

export { mtoSettings } from '#/modules/settings/schema.ts';

export { registrationReviews } from '#/modules/registrationReview/schema.ts';

export { registrationStaffUploads } from '#/modules/registrationReview/uploadSchema.ts';

export {
  eventBranches,
  eventCategories,
  eventCollaborations,
  events,
} from '#/modules/events/schema.ts';

export { jobOffers } from '#/modules/jobOffers/schema.ts';

export { partners } from '#/modules/partners/schema.ts';

export { touristArrivals, touristCountries } from '#/modules/touristStatistics/schema.ts';

export { cmsDocuments } from '#/modules/website/cmsSchema.ts';

export {
  mtoCustomerAccounts,
  mtoCustomerAccountSessions,
  mtoCustomerLoginAttempts,
} from '#/modules/customer-account/schema.ts';
