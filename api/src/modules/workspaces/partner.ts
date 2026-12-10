import { ORPCError } from '@orpc/server';
import { z } from 'zod';
import { withOrg } from '#/db/client.ts';
import type { REGISTRATION_MEMBERSHIP_TYPE_IDS } from '#/db/schema.ts';
import { mtoSettings } from '#/modules/settings/schema.ts';
import { callRemote } from './remote.ts';
import { unseal } from './vault.ts';

export const WORKSPACE_SYSTEMS = ['pms', 'tms', 'none'] as const;

type WorkspaceSystem = (typeof WORKSPACE_SYSTEMS)[number];

/** Hotels and camps run PMS, tour operators and agents TMS; the other types get none. */
const DEFAULT_SYSTEMS: Record<
  (typeof REGISTRATION_MEMBERSHIP_TYPE_IDS.company)[number],
  WorkspaceSystem
> = {
  tour_operator: 'tms',
  travel_agent: 'tms',
  hotel: 'pms',
  tourist_camp: 'pms',
  local_community: 'tms',
  tourism_service_org: 'tms',
};

export const DEFAULT_PARTNER_API_URL = 'https://new.erxes.io/api/v1';

/** The partner API, the PMS and TMS addresses, the website, and the system per company type. */
export const workspaceSettings = (orgId: string) =>
  withOrg(orgId, async (tx) => {
    const [row] = await tx
      .select({
        partnerApiUrl: mtoSettings.partnerApiUrl,
        partnerKeySecretId: mtoSettings.partnerKeySecretId,
        pmsApiUrl: mtoSettings.pmsApiUrl,
        tmsApiUrl: mtoSettings.tmsApiUrl,
        websiteUrl: mtoSettings.websiteUrl,
        workspaceSystems: mtoSettings.workspaceSystems,
      })
      .from(mtoSettings);

    const saved = row?.workspaceSystems ?? {};

    return {
      partnerApiUrl: row?.partnerApiUrl ?? '',
      partnerKeySecretId: row?.partnerKeySecretId ?? null,
      pmsApiUrl: row?.pmsApiUrl ?? '',
      tmsApiUrl: row?.tmsApiUrl ?? '',
      websiteUrl: row?.websiteUrl ?? '',
      systems: Object.fromEntries(
        Object.entries(DEFAULT_SYSTEMS).map(([type, system]) => [type, saved[type] ?? system]),
      ),
    };
  });

/** The partner API is set: its address and its secret key. */
const readyPartner = async (orgId: string) => {
  const found = await workspaceSettings(orgId);

  if (!found.partnerApiUrl || !found.partnerKeySecretId) {
    throw new ORPCError('PARTNER_NOT_SET', {
      status: 503,
      message: 'MTO has not set up its erxes.io partner API yet',
    });
  }

  return { ...found, partnerKeySecretId: found.partnerKeySecretId };
};

/** The partner token lasts 15 minutes; it is kept here until a minute before it ends. */
const tokens = new Map<string, { token: string; until: number }>();

const Token = z.object({ accessToken: z.string(), expiresIn: z.number() });

const partnerToken = async (orgId: string, apiUrl: string, keySecretId: string) => {
  const cacheKey = `${orgId}:${keySecretId}`;
  const cached = tokens.get(cacheKey);

  if (cached && cached.until > Date.now()) return cached.token;

  const { accessToken, expiresIn } = await callRemote(
    {
      method: 'POST',
      url: `${apiUrl}/auth/token`,
      body: { key: await unseal(orgId, keySecretId) },
      service: 'partner',
    },
    Token,
  );

  tokens.set(cacheKey, { token: accessToken, until: Date.now() + (expiresIn - 60) * 1000 });

  return accessToken;
};

/** Forgets MTO's partner token, after its key changed. */
export const forgetPartnerToken = (orgId: string) => {
  for (const key of tokens.keys()) if (key.startsWith(`${orgId}:`)) tokens.delete(key);
};

interface PartnerCall<S extends z.ZodType> {
  method: 'GET' | 'POST';
  path: string;
  /** The owner's erxes.io customer token, for calls that act for them. */
  ownerToken?: string;
  body?: unknown;
  answer: S;
}

/** A call to erxes.io's partner API as MTO's portal; its refusals pass through. */
export const partnerCall = async <S extends z.ZodType>(orgId: string, call: PartnerCall<S>) => {
  const partner = await readyPartner(orgId);
  const apiUrl = partner.partnerApiUrl.replace(/\/+$/, '');
  const token = await partnerToken(orgId, apiUrl, partner.partnerKeySecretId);

  return callRemote(
    {
      method: call.method,
      url: `${apiUrl}${call.path}`,
      headers: {
        'x-portal-token': token,
        ...(call.ownerToken ? { authorization: `Bearer ${call.ownerToken}` } : {}),
      },
      body: call.body,
      service: 'partner',
    },
    call.answer,
  );
};

/** An erxes.io organisation, as the partner API answers it. */
export const PartnerOrganization = z.object({
  id: z.string(),
  name: z.string(),
  subdomain: z.string(),
  workspaceUrl: z.string(),
  coreOrganizationId: z.string().nullable(),
  status: z.string(),
});

export const Owner = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string().nullable(),
});

const PortalOrganizations = z.object({ organizations: z.array(z.object({ id: z.string() })) });

const listed = new Map<string, { ids: Set<string>; until: number }>();

export const organizationExists = async (orgId: string, partnerOrgId: string) => {
  const cached = listed.get(orgId);

  if (cached && cached.until > Date.now() && cached.ids.has(partnerOrgId)) return true;

  const answer = await partnerCall(orgId, {
    method: 'GET',
    path: '/subscriptions',
    answer: PortalOrganizations,
  }).catch(() => null);

  if (!answer) return true;

  const ids = new Set(answer.organizations.map(({ id }) => id));

  listed.set(orgId, { ids, until: Date.now() + 60_000 });

  return ids.has(partnerOrgId);
};
