import { passCoreError } from '@erxes/plugin-sdk';
import { escapeLike, type FilterFields, FilterParam } from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, count, desc, eq, ilike, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { config } from '#/config.ts';
import { core, PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import {
  contacts,
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  websiteRegistrations as applications,
} from '#/db/schema.ts';
import { reads, readsCore } from '#/orpc.ts';
import {
  contactApplicationLink,
  paymentStatus,
  profileBundleTitle,
  profileDomain,
  registrationAnswer as answer,
  registrationDisplayName as displayName,
  registrationEmail as email,
  registrationEmails,
  registrationNames,
  RegistrationPaymentStatus,
  registrationPhone as phone,
  registrationPhones,
  registrationReviewLink,
  registrationStaffStatus as staffStatus,
  RegistrationStaffStatus,
  registrationStatus as status,
  RegistrationStatus as Status,
} from './listFields.ts';
import { compileRegistrationFilter } from './listFilter.ts';
import { renewalIsDue } from './membershipTerm.ts';
import { registrationReviews as reviews } from './schema.ts';

const registrationNumber = answer('registrationNumber');

const activityCategory = sql<
  string | null
>`coalesce(${applications.answers} ->> 'activityCategory', ${applications.answers} ->> 'individualActivityCategory', ${applications.answers} ->> 'orgCategories')`;

const RegistrationRow = z.object({
  id: z.string(),
  contactId: z.string().nullable(),
  contactType: z.enum(['company', 'customer']),
  membershipTypeId: z.string(),
  displayName: z.string(),
  businessName: z.string().nullable(),
  status: Status,
  staffStatus: RegistrationStaffStatus.nullable(),
  createdAt: z.date(),
  archivedAt: z.date().nullable(),
  joiningFee: z.number().nullable(),
  paymentStatus: RegistrationPaymentStatus,
  membershipValidUntil: z.date().nullable(),
  paidAt: z.date().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  registrationNumber: z.string().nullable(),
  profileBundleTitle: z.string().nullable(),
  profileDomain: z.string().nullable(),
});

const MembershipTypeId = z.enum([
  ...REGISTRATION_MEMBERSHIP_TYPE_IDS.company,
  ...REGISTRATION_MEMBERSHIP_TYPE_IDS.customer,
]);

const selection = {
  id: applications.id,
  contactId: applications.contactId,
  contactType: applications.contactType,
  membershipTypeId: applications.membershipTypeId,
  displayName,
  businessName: answer('businessName'),
  status,
  staffStatus,
  createdAt: applications.createdAt,
  archivedAt: applications.archivedAt,
  joiningFee: reviews.joiningFee,
  paymentStatus,
  membershipValidUntil: reviews.membershipValidUntil,
  paidAt: reviews.paidAt,
  email,
  phone,
  registrationNumber,
  profileBundleTitle,
  profileDomain,
};

const whereForList = (tx: Tx, filter?: SQL) =>
  tx
    .select({ ...selection })
    .from(applications)
    .leftJoin(reviews, registrationReviewLink)
    .leftJoin(contacts, contactApplicationLink)
    .where(filter);

const filterFields = {
  'subject.displayName': { type: 'text', expr: displayName },
  'subject.membershipTypeId': { type: 'select', expr: applications.membershipTypeId },
  'subject.status': { type: 'select', expr: status },
  'subject.staffStatus': { type: 'select', expr: staffStatus },
  'subject.paymentStatus': { type: 'select', expr: paymentStatus },
  'subject.registrationNumber': { type: 'text', expr: registrationNumber },
  'subject.email': { type: 'text', expr: registrationEmails },
  'subject.phone': { type: 'text', expr: registrationPhones },
  'subject.activityCategory': { type: 'text', expr: activityCategory },
  'subject.profileBundleTitle': { type: 'text', expr: profileBundleTitle },
  'subject.profileDomain': { type: 'text', expr: profileDomain },
  'subject.createdAt': { type: 'date', expr: applications.createdAt },
  'subject.membershipValidUntil': { type: 'date', expr: reviews.membershipValidUntil },
  'subject.paidAt': { type: 'date', expr: reviews.paidAt },
  'subject.joiningFee': { type: 'number', expr: reviews.joiningFee },
} satisfies FilterFields;

const list = reads(PERMISSIONS.registrations.view)
  .route({ method: 'GET' })
  .input(
    z.object({
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
      cursor: z.string().optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
      archived: z.boolean().optional(),
      membershipTypeId: MembershipTypeId.optional(),
      staffStatus: RegistrationStaffStatus.optional(),
    }),
  )
  .output(
    z.object({
      items: z.array(RegistrationRow),
      nextCursor: z.string().nullable(),
      totalCount: z.number(),
      overallCount: z.number(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const search = input.search ? `%${escapeLike(input.search)}%` : undefined;

    const scope = and(
      input.archived ? isNotNull(applications.archivedAt) : isNull(applications.archivedAt),
      input.membershipTypeId
        ? eq(applications.membershipTypeId, input.membershipTypeId)
        : undefined,
    );

    const condition = and(
      scope,
      input.staffStatus ? eq(staffStatus, input.staffStatus) : undefined,
      search
        ? or(
            ilike(registrationNames, search),
            ilike(registrationEmails, search),
            ilike(registrationPhones, search),
            ilike(registrationNumber, search),
          )
        : undefined,
      compileRegistrationFilter(filterFields, input.filter, { me: member.userId }),
    );

    const after = input.cursor
      ? sql`(${applications.createdAt}, ${applications.id}) < (
        select created_at, id from ${applications} where id = ${input.cursor}
      )`
      : undefined;

    const rows = await whereForList(tx, and(condition, after))
      .orderBy(desc(applications.createdAt), desc(applications.id))
      .limit(input.limit + 1);

    const [total] = await tx
      .select({ value: count() })
      .from(applications)
      .leftJoin(reviews, registrationReviewLink)
      .leftJoin(contacts, contactApplicationLink)
      .where(condition);

    const [overall] = await tx.select({ value: count() }).from(applications).where(scope);

    const items = rows.slice(0, input.limit);

    return {
      items,
      nextCursor: rows.length > input.limit ? (items.at(-1)?.id ?? null) : null,
      totalCount: total?.value ?? 0,
      overallCount: overall?.value ?? 0,
    };
  });

const detailColumns = {
  ...selection,
  customerId: applications.customerId,
  answers: applications.answers,
  branchIds: applications.branchIds,
  fileIds: applications.fileIds,
  adminApprovedAt: reviews.adminApprovedAt,
  adminApprovedBy: reviews.adminApprovedBy,
  ceoApprovedAt: reviews.ceoApprovedAt,
  ceoApprovedBy: reviews.ceoApprovedBy,
  rejectedAt: reviews.rejectedAt,
  rejectedBy: reviews.rejectedBy,
  rejectionReason: reviews.rejectionReason,
  holdStatus: reviews.holdStatus,
  paymentReference: reviews.paymentReference,
  updatedAt: sql<Date>`greatest(${applications.updatedAt}, ${reviews.updatedAt})`.mapWith(
    applications.updatedAt,
  ),
  joiningInvoicePending: sql<boolean>`coalesce(${reviews.joiningInvoiceKey} is not null and ${reviews.paymentStatus} = 'unpaid', false)`,
  renewalInvoicePending: sql<boolean>`${reviews.renewalInvoiceKey} is not null and
    (${reviews.renewalInvoiceId} is null or ${reviews.renewalReference} is distinct from ${reviews.renewalInvoiceId})`,
  renewalFee: reviews.renewalFee,
  renewalReference: reviews.renewalReference,
  renewedAt: reviews.renewedAt,
  renewalAnswers: applications.renewalAnswers,
  renewalSubmittedAt: applications.renewalSubmittedAt,
};

const get = reads(PERMISSIONS.registrations.view)
  .route({ method: 'GET' })
  .input(z.object({ id: z.string() }))
  .output(
    RegistrationRow.extend({
      customerId: z.string().nullable(),
      answers: z.record(z.string(), z.unknown()).nullable(),
      branchIds: z.array(z.string()),
      fileIds: z.array(z.string()),
      adminApprovedAt: z.date().nullable(),
      adminApprovedBy: z.string().nullable(),
      ceoApprovedAt: z.date().nullable(),
      ceoApprovedBy: z.string().nullable(),
      rejectedAt: z.date().nullable(),
      rejectedBy: z.string().nullable(),
      rejectionReason: z.string().nullable(),
      holdStatus: z.enum(['materials_ended', 'suspended']).nullable(),
      paymentReference: z.string().nullable(),
      updatedAt: z.date(),
      joiningInvoicePending: z.boolean(),
      renewalInvoicePending: z.boolean(),
      renewalFee: z.number().nullable(),
      renewalReference: z.string().nullable(),
      renewedAt: z.date().nullable(),
      renewalDue: z.boolean(),
      renewalAnswers: z.record(z.string(), z.unknown()).nullable(),
      renewalSubmittedAt: z.date().nullable(),
    }),
  )
  .handler(async ({ input, context: { tx } }) => {
    const [record] = await tx
      .select(detailColumns)
      .from(applications)
      .leftJoin(reviews, registrationReviewLink)
      .leftJoin(contacts, contactApplicationLink)
      .where(eq(applications.id, input.id));

    if (!record) throw new ORPCError('NOT_FOUND', { message: 'Registration not found' });

    return {
      ...record,
      renewalDue: record.membershipValidUntil
        ? renewalIsDue(record.membershipValidUntil, new Date())
        : false,
    };
  });

const summary = reads(PERMISSIONS.registrations.view)
  .route({ method: 'GET' })
  .input(z.object({ linkedOnly: z.boolean().optional() }))
  .output(z.array(z.object({ membershipTypeId: z.string(), status: Status, total: z.number() })))
  .handler(({ input, context: { tx } }) => {
    const membershipTypeId = input.linkedOnly
      ? sql<string>`coalesce(${contacts.membershipTypeId}, ${applications.membershipTypeId})`
      : applications.membershipTypeId;

    const summaryStatus = sql<
      z.infer<typeof Status>
    >`coalesce(${reviews.holdStatus}, ${reviews.manualStatus}, ${status})`;

    return tx
      .select({
        membershipTypeId,
        status: summaryStatus,
        total: count(),
      })
      .from(applications)
      .leftJoin(reviews, registrationReviewLink)
      .leftJoin(contacts, contactApplicationLink)
      .where(
        and(
          isNull(applications.archivedAt),
          input.linkedOnly ? isNotNull(contacts.contactId) : undefined,
        ),
      )
      .groupBy(membershipTypeId, summaryStatus);
  });

const attachment = readsCore(PERMISSIONS.registrations.view)
  .route({ method: 'GET' })
  .input(z.object({ id: z.string(), fileId: z.string() }))
  .output(z.object({ name: z.string(), url: z.url() }))
  .handler(async ({ input, context: { member, inOrg } }) => {
    const [application] = await inOrg((tx) =>
      tx
        .select({ ids: applications.fileIds })
        .from(applications)
        .where(eq(applications.id, input.id)),
    );

    if (!application?.ids.includes(input.fileId)) {
      throw new ORPCError('NOT_FOUND', { message: 'Registration attachment not found' });
    }

    const file = await core
      .forOrg(member.orgId)
      .files.get({ id: input.fileId })
      .catch(passCoreError('files'));

    if (!file.downloadUrl) {
      throw new ORPCError('NOT_FOUND', { message: 'Registration attachment has no download URL' });
    }

    return { name: file.name, url: new URL(file.downloadUrl, config.corePublicUrl).href };
  });

export const registrationReviewQueries = { list, get, summary, attachment };
