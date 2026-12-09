import type { RecordFilter } from '@erxes/core-contract';
import { passCoreError } from '@erxes/plugin-sdk';
import { OpenAPIHandler } from '@orpc/openapi/node';
import { onError, ORPCError, os } from '@orpc/server';
import { BodyLimitPlugin } from '@orpc/server/node';
import express from 'express';
import { z } from 'zod';
import { core } from '#/core.ts';
import { REGISTRATION_MEMBERSHIP_TYPE_IDS } from '#/db/schema.ts';
import { logger } from '#/logger.ts';
import { withOrg } from '#/db/client.ts';
import {
  getRegistration,
  isReady,
  ownedRegistrations,
  type RegistrationCustomer,
  startRegistration,
} from '#/modules/registration/registrations.ts';
import { websiteCallOf } from '#/modules/website/portal.ts';
import { FORM_SESSION_SECONDS, newFormSession } from './formSession.ts';
import { companyOf, makeWorkspace, Subdomain, Workspace, workspaceOf } from './make.ts';
import { Owner, partnerCall } from './partner.ts';

const signupProcedure = os.$context<{ orgId: string; ownerToken?: string }>();

const Email = z.email().trim().toLowerCase().max(254);

const ownerTokenOf = (ownerToken: string | undefined) => {
  if (!ownerToken) {
    throw new ORPCError('OWNER_SIGN_IN_REQUIRED', {
      status: 401,
      message: 'Sign in with your erxes.io account first',
    });
  }

  return ownerToken;
};

const companiesOf = async ({ orgId, customerId }: RegistrationCustomer) =>
  (await withOrg(orgId, (tx) => ownedRegistrations(tx, customerId))).filter(
    (row) => isReady(row) && row.contactType === 'company',
  );

const RegistrationChoice = z.object({ registrationId: z.string().min(1).max(100).optional() });

const ownerCompany = async (orgId: string, ownerToken: string, registrationId?: string) => {
  const { email } = await ownerOf(orgId, ownerToken);
  const found = await findCustomerOfOwner(orgId, email);
  const customer = found && { ...found, registrationId };
  const { registration } = customer ? await getRegistration(customer) : { registration: null };

  if (!customer || registration?.contactType !== 'company') {
    throw new ORPCError('NOT_FOUND', { message: 'Your company has no registration yet' });
  }

  return { customer: { ...customer, registrationId: registration.id }, registration };
};

const splitName = (name: string | null) => {
  const [firstName = '', ...rest] = (name ?? '').trim().split(/\s+/);

  return {
    ...(firstName && { firstName }),
    ...(rest.length > 0 && { lastName: rest.join(' ') }),
  };
};

/** The erxes.io customer the owner token signs in, with the address erxes.io verified. */
const ownerOf = async (orgId: string, ownerToken: string) => {
  const { customer } = await partnerCall(orgId, {
    method: 'GET',
    path: '/customers/me',
    ownerToken,
    answer: z.object({ customer: Owner }),
  });

  return { ...customer, email: customer.email.trim().toLowerCase() };
};

/** The MTO customer with the owner's address, when there is one. */
const findCustomerOfOwner = async (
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
const customerOfOwner = async (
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

const sendCode = signupProcedure
  .route({
    method: 'POST',
    path: '/company-signup/code',
    summary: "Email a company's owner the erxes.io code that signs them up",
  })
  .input(z.object({ email: Email }))
  .output(z.object({ sent: z.boolean(), expiresIn: z.number() }))
  .handler(({ input, context }) =>
    partnerCall(context.orgId, {
      method: 'POST',
      path: '/customers/auth/code',
      body: input,
      answer: z.object({ sent: z.boolean(), expiresIn: z.number() }),
    }),
  );

const loginCode = signupProcedure
  .route({
    method: 'POST',
    path: '/company-signup/login-code',
    summary: "Email a company owner erxes.io's sign-in code",
    description:
      'For the website server only: answers `company: false`, sending nothing, when the address has no company registration, so the website signs it in as a person.',
  })
  .input(z.object({ email: Email }))
  .output(z.object({ company: z.boolean(), expiresIn: z.number().nullable() }))
  .handler(async ({ input, context }) => {
    const customer = await findCustomerOfOwner(context.orgId, input.email);
    const companies = customer ? await companiesOf(customer) : [];

    if (companies.length === 0) return { company: false, expiresIn: null };

    const { expiresIn } = await partnerCall(context.orgId, {
      method: 'POST',
      path: '/customers/auth/code',
      body: input,
      answer: z.object({ sent: z.boolean(), expiresIn: z.number() }),
    });

    return { company: true, expiresIn };
  });

const verify = signupProcedure
  .route({
    method: 'POST',
    path: '/company-signup/verify',
    summary: 'Sign the owner in to erxes.io with the emailed code; answers the owner token',
  })
  .input(
    z.object({
      email: Email,
      code: z.string().trim().min(1).max(10),
      name: z.string().trim().max(80).optional(),
    }),
  )
  .output(z.object({ ownerToken: z.string(), expiresIn: z.number(), owner: Owner }))
  .handler(async ({ input, context }) => {
    const signed = await partnerCall(context.orgId, {
      method: 'POST',
      path: '/customers/auth/verify',
      body: input,
      answer: z.object({ customerToken: z.string(), expiresIn: z.number(), customer: Owner }),
    });

    return {
      ownerToken: signed.customerToken,
      expiresIn: signed.expiresIn,
      owner: signed.customer,
    };
  });

const create = signupProcedure
  .route({
    method: 'POST',
    path: '/company-signup',
    summary:
      "Register the signed-in owner's company with MTO and make its erxes.io workspace, as one step",
    description:
      'The owner is the erxes.io customer of X-Owner-Token; MTO finds or makes its customer from the address erxes.io verified. An owner may register several companies; a company already registered keeps its registration and gets the workspace it lacks.',
  })
  .input(
    z.object({
      membershipTypeId: z.enum(REGISTRATION_MEMBERSHIP_TYPE_IDS.company),
      companyName: z.string().trim().min(1).max(200),
      subdomain: Subdomain,
    }),
  )
  .output(Workspace.extend({ registrationId: z.string() }))
  .handler(async ({ input, context }) => {
    const ownerToken = ownerTokenOf(context.ownerToken);
    const owner = await customerOfOwner(context.orgId, ownerToken);

    const { registration } = await startRegistration(owner, {
      membershipTypeId: input.membershipTypeId,
      companyName: input.companyName,
    });

    const customer = { ...owner, registrationId: registration.id };
    const current = await workspaceOf(customer);

    if (!current.available) return { ...current, registrationId: registration.id };

    return {
      ...(await makeWorkspace(customer, ownerToken, input.subdomain)),
      registrationId: registration.id,
    };
  });

const Company = z.object({
  id: z.string(),
  companyName: z.string().nullable(),
  membershipTypeId: z.string(),
  status: z.string(),
  workspace: Workspace,
});

const me = signupProcedure
  .route({
    method: 'GET',
    path: '/company-signup/me',
    summary: "The signed-in owner, and their companies' MTO registrations and workspaces",
  })
  .output(z.object({ email: z.string(), companies: z.array(Company) }))
  .handler(async ({ context }) => {
    const ownerToken = ownerTokenOf(context.ownerToken);
    const { email } = await ownerOf(context.orgId, ownerToken);
    const customer = await findCustomerOfOwner(context.orgId, email);

    if (!customer) return { email, companies: [] };

    const companies = await Promise.all(
      (await companiesOf(customer)).map(async (registration) => ({
        id: registration.id,
        companyName: registration.companyName,
        membershipTypeId: registration.membershipTypeId,
        status: registration.status,
        workspace: await workspaceOf({ ...customer, registrationId: registration.id }),
      })),
    );

    return { email, companies };
  });

const open = signupProcedure
  .route({
    method: 'POST',
    path: '/company-signup/open',
    summary: "A 5-minute link that signs the owner into their company's workspace",
  })
  .input(RegistrationChoice)
  .output(z.object({ url: z.string(), expiresIn: z.number() }))
  .handler(async ({ input, context }) => {
    const ownerToken = ownerTokenOf(context.ownerToken);
    const { customer } = await ownerCompany(context.orgId, ownerToken, input.registrationId);
    const { link } = await companyOf(customer);

    if (!link?.partnerOrgId) {
      throw new ORPCError('NOT_FOUND', { message: 'Your company has no workspace yet' });
    }

    return partnerCall(context.orgId, {
      method: 'POST',
      path: '/organizations/open',
      ownerToken,
      body: { organizationId: link.partnerOrgId },
      answer: z.object({ url: z.string(), expiresIn: z.number() }),
    });
  });

const formSession = signupProcedure
  .route({
    method: 'POST',
    path: '/company-signup/form-session',
    summary: "A 2-hour session for the owner's registration form on the website",
    description:
      'The same session a workspace gets from `POST /network/v1/form-session`: the website sends it as X-MTO-Session to read and submit the registration.',
  })
  .input(RegistrationChoice)
  .output(z.object({ session: z.string(), expiresIn: z.number() }))
  .handler(async ({ input, context }) => {
    const ownerToken = ownerTokenOf(context.ownerToken);

    const { customer, registration } = await ownerCompany(
      context.orgId,
      ownerToken,
      input.registrationId,
    );

    return {
      session: newFormSession(context.orgId, customer.customerId, registration.id),
      expiresIn: FORM_SESSION_SECONDS,
    };
  });

export const companySignupRouter = { sendCode, loginCode, verify, create, me, open, formSession };

/** Company sign-up for the MTO website's server: one erxes.io code, no MTO website account. */
export const companySignupApi = () => {
  const router = express.Router();

  const handler = new OpenAPIHandler(companySignupRouter, {
    plugins: [new BodyLimitPlugin({ maxBodySize: 16 * 1024 })],
    interceptors: [
      onError((error) => {
        if (!(error instanceof ORPCError) || error.status >= 500) logger.error(error);
      }),
    ],
  });

  router.use(async (req, res, next) => {
    const call = await websiteCallOf(req).catch((error: unknown) => {
      if (!(error instanceof ORPCError)) throw error;

      res.status(error.status).json({ code: String(error.code), message: error.message });
    });

    if (!call) return;

    res.set('Cache-Control', 'no-store');

    const { matched } = await handler.handle(req, res, {
      prefix: '/api/portal/v1',
      context: { orgId: call.orgId, ownerToken: req.get('x-owner-token') || undefined },
    });

    if (!matched) next();
  });

  return router;
};
