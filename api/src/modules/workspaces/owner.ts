import type { RecordFilter } from '@erxes/core-contract';
import { passCoreError } from '@erxes/plugin-sdk';
import { z } from 'zod';
import { core } from '#/core.ts';
import type { RegistrationCustomer } from '#/modules/registration/registrations.ts';
import { Owner, partnerCall } from './partner.ts';

const splitName = (name: string | null) => {
  const [firstName = '', ...rest] = (name ?? '').trim().split(/\s+/);

  return {
    ...(firstName && { firstName }),
    ...(rest.length > 0 && { lastName: rest.join(' ') }),
  };
};

/** The erxes.io customer the owner token signs in, with the address erxes.io verified. */
export const ownerOf = async (orgId: string, ownerToken: string) => {
  const { customer } = await partnerCall(orgId, {
    method: 'GET',
    path: '/customers/me',
    ownerToken,
    answer: z.object({ customer: Owner }),
  });

  return { ...customer, email: customer.email.trim().toLowerCase() };
};

/** The MTO customer with the owner's address, when there is one. */
export const findCustomerOfOwner = async (
  orgId: string,
  email: string,
): Promise<RegistrationCustomer | null> => {
  const byEmail = {
    match: 'all',
    rules: [{ path: 'subject.primaryEmail', op: 'eq', value: email }],
  } satisfies z.infer<typeof RecordFilter>;

  const { data } = await core
    .forOrg(orgId)
    .customers.list({ filter: JSON.stringify(byEmail), limit: 1 })
    .catch(passCoreError('customers'));

  return data[0] ? { orgId, customerId: data[0].id } : null;
};

/** The MTO customer behind an erxes.io owner: found or made from the address erxes.io verified. */
export const customerOfOwner = async (
  orgId: string,
  ownerToken: string,
): Promise<RegistrationCustomer> => {
  const owner = await ownerOf(orgId, ownerToken);

  const { customer } = await core
    .forOrg(orgId)
    .customers.findOrCreate({
      ...splitName(owner.name),
      primaryEmail: owner.email,
      state: 'customer',
    })
    .catch(passCoreError('customers'));

  return { orgId, customerId: customer.id };
};
