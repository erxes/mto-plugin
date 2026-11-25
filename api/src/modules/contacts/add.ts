import type { RecordFilter } from '@erxes/core-contract';
import { passCoreError } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { core } from '#/core.ts';
import { contacts } from '#/db/schema.ts';
import { assertBranchEligibility } from '#/modules/branches/branches.ts';
import { type ContactType, companyCopy, customerCopy } from '#/modules/sync/copies.ts';
import { callsCore } from '#/orpc.ts';
import {
  Contact,
  contactPermissions,
  findContact,
  membershipTypeIdOf,
} from './contacts.service.ts';

const NewContact = z.object({
  name: z.string().trim().min(1).max(200),
  email: z.email().trim().toLowerCase().max(254).optional(),
  phone: z.string().trim().min(3).max(40).optional(),
  branchId: z.string().nullable().optional(),
});

type NewContact = z.infer<typeof NewContact>;

const splitName = (name: string) => {
  const [firstName = '', ...rest] = name.split(/\s+/);

  return { firstName, ...(rest.length && { lastName: rest.join(' ') }) };
};

const coreCustomer = async (orgId: string, { name, email, phone }: NewContact) => {
  const { customer } = await core
    .forOrg(orgId)
    .customers.findOrCreate({
      ...splitName(name),
      ...(email && { primaryEmail: email }),
      ...(phone && { primaryPhone: phone }),
      state: 'customer',
    })
    .catch(passCoreError('customers'));

  return { id: customer.id, copy: customerCopy(customer) };
};

const coreCompany = async (orgId: string, { name, email, phone }: NewContact) => {
  const client = core.forOrg(orgId);

  const created = await client.companies
    .create({
      primaryName: name,
      ...(email && { primaryEmail: email }),
      ...(phone && { primaryPhone: phone }),
    })
    .catch((error: unknown) => {
      if (error instanceof ORPCError && error.code === 'TAKEN') return undefined;

      return passCoreError('companies')(error);
    });

  const byName = {
    match: 'all',
    rules: [{ path: 'subject.primaryName', op: 'eq', value: name }],
  } satisfies z.infer<typeof RecordFilter>;

  const company =
    created ??
    (
      await client.companies
        .list({ filter: JSON.stringify(byName), limit: 1 })
        .catch(passCoreError('companies'))
    ).data[0];

  if (!company) throw new ORPCError('CONFLICT', { message: 'erxes has a company with this name' });

  return { id: company.id, copy: companyCopy(company) };
};

export const addContact = (contactType: ContactType) =>
  callsCore(contactPermissions[contactType].manage)
    .route({
      summary: `Add a member ${contactType}, creating its erxes core ${contactType} or reusing a matching one`,
    })
    .input(NewContact.extend({ membershipTypeId: membershipTypeIdOf(contactType) }))
    .output(Contact)
    .handler(async ({ input, context: { member, inOrg } }) => {
      const branchIds = input.branchId == null ? [] : [input.branchId];
      await inOrg((tx) => assertBranchEligibility(tx, branchIds, input.membershipTypeId));

      const { id, copy } =
        contactType === 'company'
          ? await coreCompany(member.orgId, input)
          : await coreCustomer(member.orgId, input);

      return inOrg(async (tx) => {
        await assertBranchEligibility(tx, branchIds, input.membershipTypeId);

        const [added] = await tx
          .insert(contacts)
          .values({
            ...copy,
            orgId: member.orgId,
            contactType,
            contactId: id,
            membershipTypeId: input.membershipTypeId,
            branchId: input.branchId,
            createdBy: member.userId,
          })
          .onConflictDoNothing()
          .returning({ contactId: contacts.contactId });

        if (!added)
          throw new ORPCError('CONFLICT', { message: `This ${contactType} is already added` });

        await recordActivity(tx, member.userId, {
          record: contactType,
          recordId: added.contactId,
          name: copy.name,
          action: 'created',
        });

        return findContact(tx, contactType, id);
      });
    });
