import { ORPCError, os } from '@orpc/server';
import { z } from 'zod';
import type { RegistrationCustomer } from '#/modules/registration/registrations.ts';
import { companyOf, makeWorkspace, Subdomain, Workspace, workspaceState } from './make.ts';
import { Owner, partnerCall } from './partner.ts';

const customerProcedure = os.$context<{
  customer: RegistrationCustomer;
  ownerToken?: string;
}>();

const Email = z.email().max(254);

const ownerTokenOf = (ownerToken: string | undefined) => {
  if (!ownerToken) {
    throw new ORPCError('OWNER_SIGN_IN_REQUIRED', {
      status: 401,
      message: 'Sign in with your erxes.io account first',
    });
  }

  return ownerToken;
};

const get = customerProcedure
  .route({
    method: 'GET',
    path: '/me/workspace',
    summary: "My company's PMS or TMS workspace on erxes.io, and whether MTO can make one",
  })
  .output(Workspace.extend({ connected: z.boolean() }))
  .handler(async ({ context }) => {
    const company = await companyOf(context.customer);

    return { ...workspaceState(company), connected: company.link?.status === 'connected' };
  });

const sendCode = customerProcedure
  .route({
    method: 'POST',
    path: '/me/workspace/code',
    summary: 'Email me an erxes.io sign-in code',
  })
  .input(z.object({ email: Email }))
  .output(z.object({ sent: z.boolean(), expiresIn: z.number() }))
  .handler(({ input, context }) =>
    partnerCall(context.customer.orgId, {
      method: 'POST',
      path: '/customers/auth/code',
      body: input,
      answer: z.object({ sent: z.boolean(), expiresIn: z.number() }),
    }),
  );

const verify = customerProcedure
  .route({
    method: 'POST',
    path: '/me/workspace/verify',
    summary: 'Sign in to erxes.io with the emailed code; answers the owner token for X-Owner-Token',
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
    const signed = await partnerCall(context.customer.orgId, {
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

const create = customerProcedure
  .route({
    method: 'POST',
    path: '/me/workspace',
    summary:
      "Make my company's erxes.io workspace with the PMS or TMS its type gets, and connect it to MTO",
  })
  .input(z.object({ subdomain: Subdomain }))
  .output(Workspace)
  .handler(({ input, context }) =>
    makeWorkspace(context.customer, ownerTokenOf(context.ownerToken), input.subdomain),
  );

const open = customerProcedure
  .route({
    method: 'POST',
    path: '/me/workspace/open',
    summary: 'A 5-minute link that signs me into my company workspace',
  })
  .output(z.object({ url: z.string(), expiresIn: z.number() }))
  .handler(async ({ context }) => {
    const ownerToken = ownerTokenOf(context.ownerToken);
    const { link } = await companyOf(context.customer);

    if (!link?.partnerOrgId) {
      throw new ORPCError('NOT_FOUND', { message: 'Your company has no workspace yet' });
    }

    return partnerCall(context.customer.orgId, {
      method: 'POST',
      path: '/organizations/open',
      ownerToken,
      body: { organizationId: link.partnerOrgId },
      answer: z.object({ url: z.string(), expiresIn: z.number() }),
    });
  });

export const workspaceRouter = {
  workspace: get,
  workspaceCode: sendCode,
  workspaceVerify: verify,
  workspaceCreate: create,
  workspaceOpen: open,
};
