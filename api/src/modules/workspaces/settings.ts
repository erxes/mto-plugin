import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { REGISTRATION_MEMBERSHIP_TYPE_IDS } from '#/db/schema.ts';
import { mtoSettings } from '#/modules/settings/schema.ts';
import { callsCore, reads } from '#/orpc.ts';
import {
  DEFAULT_PARTNER_API_URL,
  forgetPartnerToken,
  WORKSPACE_SYSTEMS,
  workspaceSettings,
} from './partner.ts';
import { seal } from './vault.ts';

const HttpsUrl = z.union([z.literal(''), z.url({ protocol: /^https?$/ }).max(500)]);

const CompanyType = z.enum(REGISTRATION_MEMBERSHIP_TYPE_IDS.company);

const WorkspaceSettings = z.object({
  partnerApiUrl: z.string(),
  partnerKeySaved: z.boolean(),
  pmsApiUrl: z.string(),
  tmsApiUrl: z.string(),
  websiteUrl: z.string(),
  systems: z.record(z.string(), z.enum(WORKSPACE_SYSTEMS)),
});

const shown = async (orgId: string) => {
  const saved = await workspaceSettings(orgId);

  return {
    partnerApiUrl: saved.partnerApiUrl || DEFAULT_PARTNER_API_URL,
    partnerKeySaved: !!saved.partnerKeySecretId,
    pmsApiUrl: saved.pmsApiUrl,
    tmsApiUrl: saved.tmsApiUrl,
    websiteUrl: saved.websiteUrl,
    systems: saved.systems,
  };
};

const workspace = reads(PERMISSIONS.settings.view)
  .route({ method: 'GET', summary: "Members' erxes.io workspaces: partner API, PMS and TMS" })
  .input(z.object({}))
  .output(WorkspaceSettings)
  .handler(({ context: { member } }) => shown(member.orgId));

const saveWorkspace = callsCore(PERMISSIONS.settings.manage)
  .route({
    summary:
      "Set the erxes.io partner API that makes members' workspaces, the PMS, TMS and website addresses, and which company types get which",
  })
  .input(
    z.strictObject({
      partnerApiUrl: HttpsUrl,
      /** A new secret key; left out keeps the saved one. */
      partnerKey: z
        .string()
        .trim()
        .regex(/^xos_sk_\S+$/, 'Paste the secret key, which starts with xos_sk_')
        .max(500)
        .optional(),
      pmsApiUrl: HttpsUrl,
      tmsApiUrl: HttpsUrl,
      /** Where members' workspaces open the registration form. */
      websiteUrl: HttpsUrl,
      systems: z.partialRecord(CompanyType, z.enum(WORKSPACE_SYSTEMS)),
    }),
  )
  .output(WorkspaceSettings)
  .handler(async ({ input, context: { inOrg, member } }) => {
    const before = await workspaceSettings(member.orgId);

    const partnerKeySecretId = input.partnerKey
      ? await seal(member.orgId, input.partnerKey, before.partnerKeySecretId)
      : before.partnerKeySecretId;

    const patch = {
      partnerApiUrl: input.partnerApiUrl.replace(/\/+$/, ''),
      partnerKeySecretId,
      pmsApiUrl: input.pmsApiUrl.replace(/\/+$/, ''),
      tmsApiUrl: input.tmsApiUrl.replace(/\/+$/, ''),
      websiteUrl: input.websiteUrl.replace(/\/+$/, ''),
      workspaceSystems: input.systems,
    };

    await inOrg((tx) =>
      tx
        .insert(mtoSettings)
        .values({ orgId: member.orgId, ...patch })
        .onConflictDoUpdate({ target: mtoSettings.orgId, set: patch }),
    );

    if (input.partnerKey) forgetPartnerToken(member.orgId);

    return shown(member.orgId);
  });

export const workspaceSettingsProcedures = { workspace, saveWorkspace };
