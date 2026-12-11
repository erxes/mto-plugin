import { ORPCError } from '@orpc/server';
import { eq, getTableColumns, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import {
  branches,
  contacts,
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  registrationReviews as reviews,
  websiteRegistrations as applications,
} from '#/db/schema.ts';
import {
  contactApplicationLink,
  contactPersonEmail,
  contactPersonPhone,
  paymentStatus,
  profileBundleTitle,
  profileDomain,
  registrationDisplayName,
  registrationEmail,
  RegistrationPaymentStatus,
  registrationPhone,
  registrationReviewLink,
  registrationStaffStatus,
  RegistrationStaffStatus,
  registrationStatus,
  RegistrationStatus,
} from '#/modules/registrationReview/listFields.ts';
import { type ContactType, isContact } from '#/modules/sync/copies.ts';

const { orgId, syncedAt, ...columns } = getTableColumns(contacts);

export const Contact = createSelectSchema(contacts)
  .omit({ orgId: true, syncedAt: true })
  .extend({ branchName: z.string().nullable() });

export const ContactListRow = Contact.extend({
  applicationId: z.string().nullable(),
  applicationDisplayName: z.string().nullable(),
  applicationEmail: z.string().nullable(),
  applicationPhone: z.string().nullable(),
  applicationCreatedAt: z.date().nullable(),
  applicationStatus: RegistrationStatus.nullable(),
  applicationStaffStatus: RegistrationStaffStatus.nullable(),
  paymentStatus: RegistrationPaymentStatus.nullable(),
  membershipValidUntil: z.date().nullable(),
  profileBundleTitle: z.string().nullable(),
  profileDomain: z.string().nullable(),
  contactPersonPhone: z.string().nullable(),
  contactPersonEmail: z.string().nullable(),
});

export const contactApplicationStatus = sql<z.infer<
  typeof RegistrationStatus
> | null>`case when ${applications.id} is not null then ${registrationStatus} end`;

export const contactPaymentStatus = sql<z.infer<
  typeof RegistrationPaymentStatus
> | null>`case when ${applications.id} is not null then ${paymentStatus} end`;

const applicationDisplayName = sql<
  string | null
>`case when ${applications.id} is not null then ${registrationDisplayName} end`;

export const contactRegistrationName = sql<string>`coalesce(${applicationDisplayName}, ${contacts.name})`;

export const membershipTypeIdOf = (contactType: ContactType) => {
  const ids: readonly string[] = REGISTRATION_MEMBERSHIP_TYPE_IDS[contactType];

  return Contact.shape.membershipTypeId.refine(
    (id) => ids.includes(id),
    `Not a ${contactType} registration type`,
  );
};

export const contactPermissions = {
  company: PERMISSIONS.companies,
  customer: PERMISSIONS.customers,
} as const;

const selectContacts = (tx: Tx) =>
  tx
    .select({ ...columns, branchName: branches.name })
    .from(contacts)
    .leftJoin(branches, eq(branches.id, contacts.branchId));

export const selectContactList = (tx: Tx, canViewRegistrations: boolean) =>
  tx
    .select({
      ...columns,
      branchName: branches.name,
      applicationId: applications.id,
      applicationDisplayName,
      applicationEmail: sql<
        string | null
      >`case when ${applications.id} is not null then ${registrationEmail} end`,
      applicationPhone: sql<
        string | null
      >`case when ${applications.id} is not null then ${registrationPhone} end`,
      applicationCreatedAt: applications.createdAt,
      applicationStatus: contactApplicationStatus,
      applicationStaffStatus: registrationStaffStatus,
      paymentStatus: contactPaymentStatus,
      membershipValidUntil: reviews.membershipValidUntil,
      profileBundleTitle,
      profileDomain,
      contactPersonPhone,
      contactPersonEmail,
    })
    .from(contacts)
    .leftJoin(branches, eq(branches.id, contacts.branchId))
    .leftJoin(applications, canViewRegistrations ? contactApplicationLink : sql`false`)
    .leftJoin(reviews, registrationReviewLink);

export const findContact = async (tx: Tx, contactType: ContactType, contactId: string) => {
  const [contact] = await selectContacts(tx).where(isContact(contactType, contactId)).limit(1);

  if (!contact) throw new ORPCError('NOT_FOUND', { message: `No such ${contactType}` });

  return contact;
};
