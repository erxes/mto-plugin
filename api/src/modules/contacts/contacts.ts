import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, desc, eq, ilike, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import { contacts } from '#/db/schema.ts';
import { assertBranchEligibility } from '#/modules/branches/branches.ts';
import {
  registrationNames,
  registrationStaffStatus,
} from '#/modules/registrationReview/listFields.ts';
import { type ContactType, isContact, removeContacts } from '#/modules/sync/copies.ts';
import { reads, writes } from '#/orpc.ts';
import { addContact } from './add.ts';
import {
  Contact,
  contactApplicationStatus,
  ContactListRow,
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
} satisfies FilterFields;

const ContactId = z.object({ contactId: z.string() });

const plural = { company: 'companies', customer: 'customers' } satisfies Record<
  ContactType,
  string
>;

const list = (contactType: ContactType) =>
  reads(contactPermissions[contactType].view)
    .route({
      method: 'GET',
      summary: `List the member ${plural[contactType]}, newest first, searchable by name, email or phone`,
    })
    .input(
      z.object({
        membershipTypeId: membershipTypeIdOf(contactType).optional(),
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
        search
          ? or(
              ilike(contacts.name, search),
              canViewRegistrations ? ilike(registrationNames, search) : undefined,
              ilike(contacts.email, search),
              ilike(contacts.phone, search),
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
    .route({
      method: 'GET',
      summary: `Read one member ${contactType} with its membership type and branch`,
    })
    .input(ContactId)
    .output(Contact)
    .handler(({ input, context: { tx } }) => findContact(tx, contactType, input.contactId));

const update = (contactType: ContactType) =>
  writes(contactPermissions[contactType].manage)
    .route({ summary: `Change a member ${contactType}'s membership type or branch` })
    .input(
      ContactId.extend({
        membershipTypeId: membershipTypeIdOf(contactType).optional(),
        branchId: z.string().nullable().optional(),
      }),
    )
    .output(Contact)
    .handler(async ({ input: { contactId, ...fields }, context: { tx, member } }) => {
      if (fields.membershipTypeId === undefined && fields.branchId === undefined) {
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
    .route({
      summary: `Remove a member ${contactType} and archive its registrations, keeping the erxes core ${contactType}`,
    })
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

export const contactProcedures = (contactType: ContactType) => ({
  list: list(contactType),
  get: get(contactType),
  add: addContact(contactType),
  update: update(contactType),
  remove: remove(contactType),
});
