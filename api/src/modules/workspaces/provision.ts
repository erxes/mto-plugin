import { ORPCError } from '@orpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { withOrg } from '#/db/client.ts';
import { contactLinks, contacts } from '#/db/schema.ts';
import { logger } from '#/logger.ts';
import { workspaceSettings } from './partner.ts';
import { callRemote } from './remote.ts';
import { unseal } from './vault.ts';

export const provisionJobName = 'links.provision';

export const ProvisionPayload = z.object({ linkId: z.string().min(1) });

/** How long `links.provision` keeps trying a workspace that isn't ready. */
const GIVE_UP_AFTER = 24 * 60 * 60 * 1000;

/** Worth another try later: the workspace isn't ready, or its PMS or TMS didn't answer. */
const RETRY = new Set(['NOT_READY', 'MEMBER_UNREACHABLE', 'MEMBER_ERROR']);

const linkOf = (orgId: string, linkId: string) =>
  withOrg(orgId, async (tx) => {
    const [row] = await tx
      .select({
        name: contacts.name,
        source: contactLinks.source,
        expectedOrgId: contactLinks.expectedOrgId,
        codeSecretId: contactLinks.codeSecretId,
        provisionState: contactLinks.provisionState,
        provisionStartedAt: contactLinks.provisionStartedAt,
      })
      .from(contactLinks)
      .innerJoin(
        contacts,
        and(
          eq(contacts.contactType, contactLinks.contactType),
          eq(contacts.contactId, contactLinks.contactId),
        ),
      )
      .where(eq(contactLinks.id, linkId));

    return row;
  });

const record = (
  orgId: string,
  linkId: string,
  state: 'provisioning' | 'provisioned' | 'failed',
  error: string | null,
) =>
  withOrg(orgId, (tx) =>
    tx
      .update(contactLinks)
      .set({ provisionState: state, provisionError: error })
      .where(eq(contactLinks.id, linkId)),
  );

const reason = (error: unknown) =>
  error instanceof ORPCError
    ? { code: String(error.code), text: error.message }
    : { code: 'MEMBER_ERROR', text: error instanceof Error ? error.message : String(error) };

/**
 * `links.provision`: hands the workspace MTO made on erxes.io its connection code
 * (`POST <PMS or TMS API>/mto-in/v1/provision`). A workspace not ready yet, or no answer, is
 * tried again (a throw) for a day; any other refusal ends it.
 */
export const provisionLink = async (orgId: string, linkId: string) => {
  const link = await linkOf(orgId, linkId);

  if (!link?.expectedOrgId || !link.codeSecretId || !link.source) return;

  if (link.provisionState !== 'provisioning') return;

  const settings = await workspaceSettings(orgId);
  const apiUrl = link.source === 'pms' ? settings.pmsApiUrl : settings.tmsApiUrl;

  if (!apiUrl) {
    await record(orgId, linkId, 'failed', `MTO has no ${link.source.toUpperCase()} API address`);

    return;
  }

  try {
    await callRemote(
      {
        method: 'POST',
        url: `${apiUrl.replace(/\/+$/, '')}/mto-in/v1/provision`,
        body: {
          orgId: link.expectedOrgId,
          code: await unseal(orgId, link.codeSecretId),
          member: { name: link.name },
        },
        service: 'member',
      },
      z.unknown(),
    );
  } catch (error) {
    const { code, text } = reason(error);
    const late = Date.now() - (link.provisionStartedAt?.getTime() ?? Date.now()) > GIVE_UP_AFTER;

    logger.warn({ orgId, linkId, code }, 'workspace not provisioned');

    if (!RETRY.has(code) || late) {
      await record(orgId, linkId, 'failed', text);

      return;
    }

    await record(orgId, linkId, 'provisioning', text);
    throw error;
  }

  await record(orgId, linkId, 'provisioned', null);
};
