import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { type Tx, withOrg } from '#/db/client.ts';
import { contactLinks, contacts, contactTouristCounts, websiteRegistrations } from '#/db/schema.ts';
import { FORM_SESSION_SECONDS, newFormSession } from '#/modules/workspaces/formSession.ts';
import { workspaceSettings } from '#/modules/workspaces/partner.ts';
import type { Member, Stats } from './protocol.ts';

/** What each call of the network protocol does, for the link its code named. */
export interface Caller {
  orgId: string;
  linkId: string;
}

/** A code is used from one organisation only: the one that connected with it first. */
export class WrongOrganization extends Error {}

/** Counts arrive only after `connect`. */
export class NotConnected extends Error {}

/** The member company has no registration made on the website to fill in. */
export class NoRegistration extends Error {}

/** MTO has not said where its website is. */
export class WebsiteNotSet extends Error {}

const NETWORK_NAME = 'MTO';

/** The link and its member's name, locked until the transaction ends, so its calls take turns. */
const lockedLink = async (tx: Tx, linkId: string) => {
  const [row] = await tx
    .select({
      status: contactLinks.status,
      sourceOrgId: contactLinks.sourceOrgId,
      expectedOrgId: contactLinks.expectedOrgId,
      lastSentAt: contactLinks.lastSentAt,
      memberName: contacts.name,
    })
    .from(contactLinks)
    .innerJoin(
      contacts,
      and(
        eq(contacts.contactType, contactLinks.contactType),
        eq(contacts.contactId, contactLinks.contactId),
      ),
    )
    .where(eq(contactLinks.id, linkId))
    .for('update', { of: contactLinks });

  if (!row) throw new Error(`link ${linkId} went while its call ran`);

  return row;
};

const networkOf = (memberName: string) => ({ name: NETWORK_NAME, memberName });

/** The member's PMS or TMS says who it is. Its first call connects the link. */
export const connectLink = (
  { orgId, linkId }: Caller,
  { member }: { member: z.infer<typeof Member> },
) =>
  withOrg(orgId, async (tx) => {
    const link = await lockedLink(tx, linkId);

    const owner = link.sourceOrgId ?? link.expectedOrgId;

    if (owner && owner !== member.sourceOrgId) throw new WrongOrganization();

    await tx
      .update(contactLinks)
      .set({
        status: 'connected',
        source: member.source,
        sourceOrgId: member.sourceOrgId,
        sourceName: member.name,
        connectedAt: sql`coalesce(${contactLinks.connectedAt}, now())`,
      })
      .where(eq(contactLinks.id, linkId));

    return { network: networkOf(link.memberName), status: 'connected' as const };
  });

/** One row per country and month: the same country sent twice is added up. */
const countRows = (orgId: string, linkId: string, months: Stats['months']) =>
  months.flatMap(({ month, countries }) => {
    const totals = new Map<string, { countryCode: string; countryName: string; count: number }>();

    for (const { code, name, count } of countries) {
      const key = code || name.toLowerCase();
      const row = totals.get(key);

      totals.set(key, {
        countryCode: code,
        countryName: row?.countryName ?? name,
        count: (row?.count ?? 0) + count,
      });
    }

    return [...totals.values()].map((row) => ({ ...row, orgId, linkId, month: `${month}-01` }));
  });

/** Replaces the months the snapshot names, unless a later snapshot already did. */
export const takeStats = ({ orgId, linkId }: Caller, stats: Stats) =>
  withOrg(orgId, async (tx) => {
    const link = await lockedLink(tx, linkId);

    if (link.status !== 'connected') throw new NotConnected();

    const sentAt = new Date(stats.sentAt);

    if (link.lastSentAt && sentAt < link.lastSentAt) return { status: link.status, rows: 0 };

    const rows = countRows(orgId, linkId, stats.months);
    const months = stats.months.map(({ month }) => `${month}-01`);

    if (months.length) {
      await tx
        .delete(contactTouristCounts)
        .where(
          and(eq(contactTouristCounts.linkId, linkId), inArray(contactTouristCounts.month, months)),
        );
    }

    if (rows.length) await tx.insert(contactTouristCounts).values(rows);

    await tx.update(contactLinks).set({ lastSentAt: sentAt }).where(eq(contactLinks.id, linkId));

    return { status: link.status, rows: rows.length };
  });

export const linkStatus = ({ orgId, linkId }: Caller) =>
  withOrg(orgId, async (tx) => {
    const link = await lockedLink(tx, linkId);

    return {
      network: networkOf(link.memberName),
      status: link.status,
      lastSentAt: link.lastSentAt?.toISOString() ?? null,
      expectedOrgId: link.expectedOrgId,
    };
  });

/** The member removed the code: it stops working, the counts it sent stay. */
export const disconnectLink = ({ orgId, linkId }: Caller) =>
  withOrg(orgId, async (tx) => {
    await lockedLink(tx, linkId);
    await tx
      .update(contactLinks)
      .set({ status: 'disconnected', codeHash: null })
      .where(eq(contactLinks.id, linkId));
  });

/** Where the member's workspace opens its registration form, as its applicant, for a while. */
export const formSession = async ({ orgId, linkId }: Caller) => {
  const registration = await withOrg(orgId, async (tx) => {
    const [link] = await tx
      .select({
        status: contactLinks.status,
        contactType: contactLinks.contactType,
        contactId: contactLinks.contactId,
      })
      .from(contactLinks)
      .where(eq(contactLinks.id, linkId));

    if (link?.status !== 'connected') throw new NotConnected();

    const [row] = await tx
      .select({ id: websiteRegistrations.id, customerId: websiteRegistrations.customerId })
      .from(websiteRegistrations)
      .where(
        and(
          eq(websiteRegistrations.contactType, link.contactType),
          eq(websiteRegistrations.contactId, link.contactId),
          isNotNull(websiteRegistrations.customerId),
          isNull(websiteRegistrations.archivedAt),
        ),
      );

    return row ?? null;
  });

  if (!registration?.customerId) throw new NoRegistration();

  const { websiteUrl } = await workspaceSettings(orgId);

  if (!websiteUrl) throw new WebsiteNotSet();

  const session = newFormSession(orgId, registration.customerId, registration.id);

  return {
    url: `${websiteUrl}/embed/registration#session=${session}`,
    expiresIn: FORM_SESSION_SECONDS,
  };
};
