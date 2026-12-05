import { enqueueJob } from '@erxes/plugin-sdk';
import { ORPCError, os } from '@orpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { withOrg } from '#/db/client.ts';
import { contactLinks, LINK_STATUSES, PROVISION_STATES } from '#/db/schema.ts';
import { newCode } from '#/modules/ingest/code.ts';
import {
  getRegistration,
  type RegistrationCustomer,
} from '#/modules/registration/registrations.ts';
import { Owner, PartnerOrganization, partnerCall, workspaceSettings } from './partner.ts';
import { provisionJobName } from './provision.ts';
import { seal } from './vault.ts';

const customerProcedure = os.$context<{
  customer: RegistrationCustomer;
  ownerToken?: string;
}>();

const Email = z.email().max(254);

const System = z.enum(['pms', 'tms']);

const Workspace = z.object({
  available: z.boolean(),
  system: System.nullable(),
  companyName: z.string().nullable(),
  workspace: z
    .object({
      workspaceUrl: z.string().nullable(),
      provisionState: z.enum(PROVISION_STATES).nullable(),
      provisionError: z.string().nullable(),
      status: z.enum(LINK_STATUSES),
    })
    .nullable(),
});

/** The signed-in member's company, the system its type gets, and its workspace so far. */
const companyOf = async (customer: RegistrationCustomer) => {
  const { registration } = await getRegistration(customer);

  if (!registration || registration.contactType !== 'company') {
    return { registration: null, system: null, link: null, ready: false };
  }

  const settings = await workspaceSettings(customer.orgId);
  const chosen = settings.systems[registration.membershipTypeId];
  const system = chosen === 'pms' || chosen === 'tms' ? chosen : null;
  const apiUrl = system === 'pms' ? settings.pmsApiUrl : settings.tmsApiUrl;

  const link = await withOrg(customer.orgId, async (tx) => {
    const [row] = await tx
      .select({
        id: contactLinks.id,
        partnerOrgId: contactLinks.partnerOrgId,
        workspaceUrl: contactLinks.workspaceUrl,
        provisionState: contactLinks.provisionState,
        provisionError: contactLinks.provisionError,
        status: contactLinks.status,
      })
      .from(contactLinks)
      .where(
        and(
          eq(contactLinks.contactType, 'company'),
          eq(contactLinks.contactId, registration.contactId),
        ),
      );

    return row ?? null;
  });

  return {
    registration,
    system,
    link,
    ready: !!(system && apiUrl && settings.partnerApiUrl && settings.partnerKeySecretId),
  };
};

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
  .output(Workspace)
  .handler(async ({ context }) => {
    const { registration, system, link, ready } = await companyOf(context.customer);

    return {
      available: ready && !link?.partnerOrgId && link?.status !== 'connected',
      system,
      companyName: registration?.companyName ?? null,
      workspace: link?.partnerOrgId
        ? {
            workspaceUrl: link.workspaceUrl,
            provisionState: link.provisionState,
            provisionError: link.provisionError,
            status: link.status,
          }
        : null,
    };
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

const Subdomain = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/, 'Use 3 to 32 letters, digits or dashes');

interface NewWorkspace {
  linkId: string;
  contactId: string;
  system: 'pms' | 'tms';
  organization: z.infer<typeof PartnerOrganization>;
}

/** The company's link for its new workspace: a new code, sealed, and its provisioning queued. */
const saveWorkspaceLink = async (
  { orgId, customerId }: RegistrationCustomer,
  { linkId, contactId, system, organization }: NewWorkspace,
) => {
  const { code, hash } = newCode(orgId, linkId);
  const codeSecretId = await seal(orgId, code, null);
  const waiting = organization.coreOrganizationId === null;

  const fields = {
    codeHash: hash,
    status: 'issued' as const,
    source: system,
    sourceOrgId: null,
    expectedOrgId: organization.coreOrganizationId,
    partnerOrgId: organization.id,
    workspaceUrl: organization.workspaceUrl,
    codeSecretId,
    provisionState: waiting ? ('failed' as const) : ('provisioning' as const),
    provisionError: waiting ? 'erxes.io has not made the workspace yet' : null,
    provisionStartedAt: new Date(),
  };

  await withOrg(orgId, async (tx) => {
    await tx
      .insert(contactLinks)
      .values({
        id: linkId,
        orgId,
        contactType: 'company',
        contactId,
        createdBy: `customer:${customerId}`,
        ...fields,
      })
      .onConflictDoUpdate({ target: contactLinks.id, set: fields });

    if (!waiting) {
      await enqueueJob(tx, {
        orgId,
        name: provisionJobName,
        payload: { linkId },
        dedupeKey: `${provisionJobName}:${linkId}:${organization.id}`,
      });
    }
  });

  return fields;
};

const create = customerProcedure
  .route({
    method: 'POST',
    path: '/me/workspace',
    summary:
      "Make my company's erxes.io workspace with the PMS or TMS its type gets, and connect it to MTO",
  })
  .input(z.object({ subdomain: Subdomain }))
  .output(Workspace)
  .handler(async ({ input, context }) => {
    const { orgId } = context.customer;
    const ownerToken = ownerTokenOf(context.ownerToken);
    const { registration, system, link, ready } = await companyOf(context.customer);

    if (!registration || !system || !ready) {
      throw new ORPCError('WORKSPACE_UNAVAILABLE', {
        status: 409,
        message: 'MTO does not make a workspace for this membership type',
      });
    }

    if (link?.partnerOrgId) {
      throw new ORPCError('WORKSPACE_EXISTS', {
        status: 409,
        message: 'Your company already has a workspace',
      });
    }

    if (link?.status === 'connected') {
      throw new ORPCError('ALREADY_CONNECTED', {
        status: 409,
        message: "Your company's PMS or TMS is already connected to MTO",
      });
    }

    const { organization } = await partnerCall(orgId, {
      method: 'POST',
      path: '/organizations',
      ownerToken,
      body: {
        name: registration.companyName ?? input.subdomain,
        subdomain: input.subdomain,
        plugins: [system],
      },
      answer: z.object({ organization: PartnerOrganization }),
    });

    const fields = await saveWorkspaceLink(context.customer, {
      linkId: link?.id ?? crypto.randomUUID(),
      contactId: registration.contactId,
      system,
      organization,
    });

    return {
      available: false,
      system,
      companyName: registration.companyName,
      workspace: {
        workspaceUrl: organization.workspaceUrl,
        provisionState: fields.provisionState,
        provisionError: fields.provisionError,
        status: 'issued',
      },
    };
  });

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
