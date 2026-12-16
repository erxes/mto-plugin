import { randomUUID } from 'node:crypto';
import { isNull, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { branches } from '#/modules/branches/schema.ts';
import { table } from './table.ts';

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
  customer: ['tour_guide', 'teacher', 'tourist_transport_driver', 'chef'],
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
    availableForWork: boolean().notNull().default(false),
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

export const LINK_SOURCES = ['pms', 'tms'] as const;

export const PROVISION_STATES = ['provisioning', 'provisioned', 'failed'] as const;

export const LINK_STATUSES = ['issued', 'connected', 'disconnected'] as const;

/** Staff review of a member company on the network: one made by sign-up waits for approval. */
export const MEMBER_STATUSES = ['pending', 'approved', 'suspended'] as const;

/**
 * A member's connection to its PMS or TMS: MTO makes a code for the member, the member pastes it
 * into the plugin's MTO integration, and the plugin then sends its tourist counts with it.
 */
export const contactLinks = table(
  'contact_links',
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    orgId: text().notNull(),
    contactType: text({ enum: CONTACT_TYPES }).notNull(),
    contactId: text().notNull(),
    codeHash: text(),
    status: text({ enum: LINK_STATUSES }).notNull().default('issued'),
    source: text({ enum: LINK_SOURCES }),
    sourceOrgId: text(),
    sourceName: text().notNull().default(''),
    connectedAt: timestamp({ withTimezone: true }),
    lastSentAt: timestamp({ withTimezone: true }),
    /** The erxes.io workspace MTO made for the member: only it may connect with the code. */
    expectedOrgId: text(),
    partnerOrgId: text(),
    workspaceUrl: text(),
    /** The code `links.provision` hands the workspace, sealed in core's vault. */
    codeSecretId: text(),
    provisionState: text({ enum: PROVISION_STATES }),
    provisionError: text(),
    provisionStartedAt: timestamp({ withTimezone: true }),
    memberStatus: text({ enum: MEMBER_STATUSES }).notNull().default('approved'),
    createdBy: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique('mto_contact_links_org_id_key').on(t.orgId, t.id),
    uniqueIndex('mto_contact_links_contact_key').on(t.orgId, t.contactType, t.contactId),
    foreignKey({
      name: 'mto_contact_links_contact_fkey',
      columns: [t.orgId, t.contactType, t.contactId],
      foreignColumns: [contacts.orgId, contacts.contactType, contacts.contactId],
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
  ],
);

/** What a linked member's PMS or TMS counted: tourists who arrived in a month, by country. */
export const contactTouristCounts = table(
  'contact_tourist_counts',
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    orgId: text().notNull(),
    linkId: text().notNull(),
    month: date().notNull(),
    countryCode: text().notNull().default(''),
    countryName: text().notNull(),
    count: integer().notNull(),
  },
  (t) => [
    foreignKey({
      name: 'mto_contact_tourist_counts_link_fkey',
      columns: [t.orgId, t.linkId],
      foreignColumns: [contactLinks.orgId, contactLinks.id],
    }).onDelete('cascade'),
    check('mto_contact_tourist_counts_count_check', sql`${t.count} >= 0`),
    uniqueIndex('mto_contact_tourist_counts_key').on(
      t.orgId,
      t.linkId,
      t.month,
      t.countryCode,
      t.countryName,
    ),
    index('mto_contact_tourist_counts_org_month_idx').on(t.orgId, t.month),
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
    renewalAnswers: jsonb().$type<Record<string, unknown>>(),
    renewalFor: timestamp({ withTimezone: true }),
    renewalSubmittedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    uniqueIndex('mto_website_registrations_customer_key')
      .on(t.orgId, t.customerId, t.contactType, sql`lower(coalesce(${t.companyName}, ''))`)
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

export { jobApplications, jobOffers } from '#/modules/jobOffers/schema.ts';

export { partners } from '#/modules/partners/schema.ts';

export { touristArrivals, touristCountries } from '#/modules/touristStatistics/schema.ts';

export { cmsDocuments } from '#/modules/website/cmsSchema.ts';

export {
  mtoCustomerAccounts,
  mtoCustomerAccountSessions,
  mtoCustomerLoginAttempts,
} from '#/modules/customer-account/schema.ts';
