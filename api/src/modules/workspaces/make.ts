import { enqueueJob, passCoreError } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { core } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import {
  contactLinks,
  LINK_STATUSES,
  PROVISION_STATES,
  websiteRegistrations,
} from '#/db/schema.ts';
import { newCode } from '#/modules/ingest/code.ts';
import { companyNameInUse, companyNameTaken, findCompany } from '#/modules/registration/company.ts';
import {
  getRegistration,
  ownedRegistrationNamed,
  type RegistrationCustomer,
} from '#/modules/registration/registrations.ts';
import {
  organizationExists,
  PartnerOrganization,
  partnerCall,
  workspaceSettings,
} from './partner.ts';
import { provisionJobName } from './provision.ts';
import { seal } from './vault.ts';

const System = z.enum(['pms', 'tms']);

export const Workspace = z.object({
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

const systemOf = async (orgId: string, membershipTypeId: string) => {
  const settings = await workspaceSettings(orgId);
  const chosen = settings.systems[membershipTypeId];
  const system = chosen === 'pms' || chosen === 'tms' ? chosen : null;
  const apiUrl = system === 'pms' ? settings.pmsApiUrl : settings.tmsApiUrl;

  return {
    system,
    ready: !!(system && apiUrl && settings.partnerApiUrl && settings.partnerKeySecretId),
  };
};

/** The signed-in member's company, the system its type gets, and its workspace so far. */
export const companyOf = async (customer: RegistrationCustomer) => {
  const { registration } = await getRegistration(customer);

  if (!registration || registration.contactType !== 'company') {
    return { registration: null, system: null, link: null, ready: false, removed: false };
  }

  const { system, ready } = await systemOf(customer.orgId, registration.membershipTypeId);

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

  const removed =
    !!link?.partnerOrgId && !(await organizationExists(customer.orgId, link.partnerOrgId));

  return {
    registration,
    system,
    link:
      link && removed
        ? {
            ...link,
            partnerOrgId: null,
            workspaceUrl: null,
            provisionState: null,
            provisionError: null,
            status: 'disconnected' as const,
          }
        : link,
    ready,
    removed,
  };
};

export type WorkspaceState = z.infer<typeof Workspace>;

export const workspaceState = ({
  registration,
  system,
  link,
  ready,
  removed,
}: Awaited<ReturnType<typeof companyOf>>): WorkspaceState => ({
  available: ready && !removed && !link?.partnerOrgId && link?.status !== 'connected',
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
});

/** The company's workspace so far, and whether MTO can make one for it. */
export const workspaceOf = async (customer: RegistrationCustomer): Promise<WorkspaceState> =>
  workspaceState(await companyOf(customer));

export const Subdomain = z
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
        memberStatus: 'pending',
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

const newOrganization = async (
  orgId: string,
  ownerToken: string,
  body: { name: string; subdomain: string; system: 'pms' | 'tms' },
) => {
  const { organization } = await partnerCall(orgId, {
    method: 'POST',
    path: '/organizations',
    ownerToken,
    body: { name: body.name, subdomain: body.subdomain, plugins: [body.system] },
    answer: z.object({ organization: PartnerOrganization }),
  });

  return organization;
};

const releaseCompanyName = async (orgId: string, companyName: string) => {
  const company = await findCompany(orgId, companyName);
  const registrationId = company?.sourceDetails.mtoRegistration;

  if (!company || typeof registrationId !== 'string') return false;

  const held = await withOrg(orgId, async (tx) => {
    const [registration] = await tx
      .select({ status: websiteRegistrations.status, contactId: websiteRegistrations.contactId })
      .from(websiteRegistrations)
      .where(
        and(eq(websiteRegistrations.id, registrationId), isNull(websiteRegistrations.archivedAt)),
      );

    if (!registration || registration.status !== 'draft' || !registration.contactId) return null;

    const [link] = await tx
      .select({ partnerOrgId: contactLinks.partnerOrgId })
      .from(contactLinks)
      .where(
        and(
          eq(contactLinks.contactType, 'company'),
          eq(contactLinks.contactId, registration.contactId),
        ),
      );

    return { link: link ?? null };
  });

  if (!held || (held.link && !held.link.partnerOrgId)) return false;

  if (held.link?.partnerOrgId && (await organizationExists(orgId, held.link.partnerOrgId))) {
    return false;
  }

  await core
    .forOrg(orgId)
    .companies.update({
      id: company.id,
      primaryName: `${companyName} (устгагдсан ${new Date().toISOString().slice(0, 10)})`,
    })
    .catch(passCoreError('companies'));

  await withOrg(orgId, (tx) =>
    tx
      .update(websiteRegistrations)
      .set({ archivedAt: new Date() })
      .where(eq(websiteRegistrations.id, registrationId)),
  );

  return true;
};

export const organizationForNewCompany = async (
  owner: RegistrationCustomer,
  ownerToken: string,
  input: { membershipTypeId: string; companyName: string; subdomain: string },
) => {
  if (await ownedRegistrationNamed(owner, input.companyName)) return undefined;

  if (
    (await companyNameInUse(owner.orgId, input.companyName)) &&
    !(await releaseCompanyName(owner.orgId, input.companyName))
  ) {
    throw companyNameTaken();
  }

  const { system, ready } = await systemOf(owner.orgId, input.membershipTypeId);

  if (!system || !ready) return undefined;

  return newOrganization(owner.orgId, ownerToken, {
    name: input.companyName,
    subdomain: input.subdomain,
    system,
  });
};

/** Makes the company's erxes.io workspace with the PMS or TMS its type gets, owned by `ownerToken`'s customer. */
export const makeWorkspace = async (
  customer: RegistrationCustomer,
  ownerToken: string,
  subdomain: string,
  made?: z.infer<typeof PartnerOrganization>,
): Promise<WorkspaceState> => {
  const { orgId } = customer;
  const { registration, system, link, ready } = await companyOf(customer);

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

  const organization =
    made ??
    (await newOrganization(orgId, ownerToken, {
      name: registration.companyName ?? subdomain,
      subdomain,
      system,
    }));

  const fields = await saveWorkspaceLink(customer, {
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
};
