import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, desc, eq, ilike, isNotNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import {
  contacts,
  registrationReviews as reviews,
  websiteRegistrations as applications,
} from '#/db/schema.ts';
import { assertBranchEligibility } from '#/modules/branches/branches.ts';
import {
  registrationEmails,
  registrationNames,
  registrationPhones,
  registrationStaffStatus,
} from '#/modules/registrationReview/listFields.ts';
import { type ContactType, isContact, removeContacts } from '#/modules/sync/copies.ts';
import { reads, writes } from '#/orpc.ts';
import { addContact } from './add.ts';
import {
  Contact,
  contactApplicationStatus,
  ContactListRow,
  contactPaymentStatus,
  contactPermissions,
  contactRegistrationName,
  findContact,
  membershipTypeIdOf,
  selectContactList,
} from './contacts.service.ts';

const FILTER_FIELDS = {
  'subject.name': { type: 'text', expr: contacts.name },
  'subject.membershipTypeId': { type: 'select', expr: contacts.membershipTypeId },
  'subject.branchId': { type: 'select', expr: contacts.branchId },
  'subject.createdBy': { type: 'member', expr: contacts.createdBy },
} satisfies FilterFields;

const REGISTRATION_FILTER_FIELDS = {
  ...FILTER_FIELDS,
  'subject.applicationStatus': { type: 'select', expr: contactApplicationStatus },
  'subject.applicationStaffStatus': { type: 'select', expr: registrationStaffStatus },
  'subject.paymentStatus': { type: 'select', expr: contactPaymentStatus },
  'subject.membershipValidUntil': { type: 'date', expr: reviews.membershipValidUntil },
  'subject.paidAt': { type: 'date', expr: reviews.paidAt },
  'subject.applicationCreatedAt': { type: 'date', expr: applications.createdAt },
} satisfies FilterFields;

const ContactId = z.object({ contactId: z.string() });

const list = (contactType: ContactType) =>
  reads(contactPermissions[contactType].view)
    .route({ method: 'GET' })
    .input(
      z.object({
        membershipTypeId: membershipTypeIdOf(contactType).optional(),
        linkedOnly: z.boolean().optional(),
        search: z.string().trim().max(200).optional(),
        filter: FilterParam.optional(),
        cursor: z.string().optional(),
        limit: z.coerce.number().int().min(1).max(100).default(50),
      }),
    )
    .output(
      z.object({
        items: z.array(ContactListRow),
        nextCursor: z.string().nullable(),
        totalCount: z.number(),
      }),
    )
    .handler(async ({ input, context: { tx, member } }) => {
      const after = input.cursor
        ? sql`(${contacts.createdAt}, ${contacts.contactId}) < (select created_at, contact_id from ${contacts} where contact_type = ${contactType} and contact_id = ${input.cursor})`
        : undefined;

      const search = input.search ? `%${escapeLike(input.search)}%` : undefined;
      const canViewRegistrations = member.can(PERMISSIONS.registrations.view);

      const registrationName =
        canViewRegistrations && input.membershipTypeId ? contactRegistrationName : undefined;

      const filterFields: FilterFields = canViewRegistrations
        ? {
            ...REGISTRATION_FILTER_FIELDS,
            'subject.name': { type: 'text', expr: registrationName ?? contacts.name },
          }
        : FILTER_FIELDS;

      const condition = and(
        eq(contacts.contactType, contactType),
        input.membershipTypeId ? eq(contacts.membershipTypeId, input.membershipTypeId) : undefined,
        input.linkedOnly && canViewRegistrations ? isNotNull(applications.id) : undefined,
        search
          ? or(
              ilike(contacts.name, search),
              canViewRegistrations ? ilike(registrationNames, search) : undefined,
              ilike(registrationEmails, search),
              ilike(registrationPhones, search),
            )
          : undefined,
        compileFilter(filterFields, input.filter, { me: member.userId }),
      );

      const rows = await selectContactList(tx, canViewRegistrations)
        .where(and(condition, after))
        .orderBy(desc(contacts.createdAt), desc(contacts.contactId))
        .limit(input.limit + 1);

      const page = rows.slice(0, input.limit);

      return {
        items: page,
        nextCursor: rows.length > input.limit ? (page.at(-1)?.contactId ?? null) : null,
        totalCount: await tx.$count(
          selectContactList(tx, canViewRegistrations).where(condition).as('filtered_contacts'),
        ),
      };
    });

const get = (contactType: ContactType) =>
  reads(contactPermissions[contactType].view)
    .route({ method: 'GET' })
    .input(ContactId)
    .output(Contact)
    .handler(({ input, context: { tx } }) => findContact(tx, contactType, input.contactId));

const update = (contactType: ContactType) =>
  writes(contactPermissions[contactType].manage)
    .input(
      ContactId.extend({
        membershipTypeId: membershipTypeIdOf(contactType).optional(),
        branchId: z.string().nullable().optional(),
        availableForWork: z.boolean().optional(),
      }),
    )
    .output(Contact)
    .handler(async ({ input: { contactId, ...fields }, context: { tx, member } }) => {
      if (contactType === 'company' && fields.availableForWork !== undefined) {
        throw new ORPCError('BAD_REQUEST', {
          message: 'Only individuals show availability for work',
        });
      }

      if (Object.values(fields).every((value) => value === undefined)) {
        return findContact(tx, contactType, contactId);
      }

      const where = isContact(contactType, contactId);

      const [current] = await tx
        .select({ branchId: contacts.branchId, membershipTypeId: contacts.membershipTypeId })
        .from(contacts)
        .where(where)
        .for('update');

      if (!current) throw new ORPCError('NOT_FOUND', { message: `No such ${contactType}` });

      const membershipTypeId = fields.membershipTypeId ?? current.membershipTypeId;
      const branchId = fields.branchId === undefined ? current.branchId : fields.branchId;

      if (
        branchId !== null &&
        (branchId !== current.branchId || membershipTypeId !== current.membershipTypeId)
      ) {
        await assertBranchEligibility(tx, [branchId], membershipTypeId);
      }

      const changes = or(
        fields.membershipTypeId === undefined
          ? undefined
          : ne(contacts.membershipTypeId, fields.membershipTypeId),
        fields.branchId === undefined
          ? undefined
          : sql`${contacts.branchId} is distinct from ${fields.branchId}`,
        fields.availableForWork === undefined
          ? undefined
          : ne(contacts.availableForWork, fields.availableForWork),
      );

      const [updated] = await tx
        .update(contacts)
        .set(fields)
        .where(and(where, changes))
        .returning({ name: contacts.name });

      if (updated) {
        await recordActivity(tx, member.userId, {
          record: contactType,
          recordId: contactId,
          name: updated.name,
          action: 'updated',
        });
      }

      return findContact(tx, contactType, contactId);
    });

const remove = (contactType: ContactType) =>
  writes(contactPermissions[contactType].manage)
    .input(ContactId)
    .output(ContactId)
    .handler(async ({ input, context: { tx, member } }) => {
      const [removed] = await removeContacts(tx, contactType, [input.contactId]);

      if (!removed) throw new ORPCError('NOT_FOUND', { message: `No such ${contactType}` });

      await recordActivity(tx, member.userId, {
        record: contactType,
        recordId: removed.contactId,
        name: removed.name,
        action: 'deleted',
      });

      return { contactId: removed.contactId };
    });

const registration = (contactType: ContactType) =>
  reads(PERMISSIONS.registrations.view)
    .route({ method: 'GET', summary: "The contact's membership registration, if it has one" })
    .input(ContactId)
    .output(z.object({ id: z.string().nullable() }))
    .handler(async ({ input, context: { tx } }) => {
      const [row] = await tx
        .select({ id: applications.id })
        .from(applications)
        .where(
          and(
            eq(applications.contactType, contactType),
            eq(applications.contactId, input.contactId),
          ),
        )
        .limit(1);

      return { id: row?.id ?? null };
    });

export const contactProcedures = (contactType: ContactType) => ({
  list: list(contactType),
  get: get(contactType),
  registration: registration(contactType),
  add: addContact(contactType),
  update: update(contactType),
  remove: remove(contactType),
});
