import type { Customer, RecordFilter } from '@erxes/core-contract';
import { passCoreError } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import type { z } from 'zod';
import { core } from '#/core.ts';
import { companyCopy } from '#/modules/sync/copies.ts';

export const findCompany = async (orgId: string, companyName: string) => {
  const filter = {
    match: 'all',
    rules: [{ path: 'subject.primaryName', op: 'eq', value: companyName }],
  } satisfies z.infer<typeof RecordFilter>;

  const { data } = await core
    .forOrg(orgId)
    .companies.list({ filter: JSON.stringify(filter), limit: 1 })
    .catch(passCoreError('companies'));

  return data[0];
};

export const companyNameTaken = () =>
  new ORPCError('CONFLICT', { message: 'A company with this name is already registered' });

export const companyNameInUse = async (orgId: string, companyName: string) =>
  Boolean(await findCompany(orgId, companyName));

export const registerCompany = async (
  orgId: string,
  customer: Customer,
  registrationId: string,
  companyName: string,
) => {
  const client = core.forOrg(orgId);

  const created = await client.companies
    .create({
      primaryName: companyName,
      primaryEmail: customer.primaryEmail ?? undefined,
      primaryPhone: customer.primaryPhone ?? undefined,
      source: 'website',
      sourceDetails: { mtoRegistration: registrationId },
    })
    .catch((error: unknown) => {
      if (error instanceof ORPCError && error.code === 'TAKEN') return undefined;

      return passCoreError('companies')(error);
    });

  const company = created ?? (await findCompany(orgId, companyName));

  if (company?.sourceDetails.mtoRegistration !== registrationId) throw companyNameTaken();

  await client.customers
    .linkCompany({ id: customer.id, companyId: company.id })
    .catch(passCoreError('customers'));

  return { id: company.id, copy: companyCopy(company) };
};
