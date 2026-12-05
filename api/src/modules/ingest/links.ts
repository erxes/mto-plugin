import { escapeLike } from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, asc, desc, eq, gte, ilike, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import {
  contactLinks,
  contacts,
  contactTouristCounts,
  LINK_SOURCES,
  LINK_STATUSES,
  PROVISION_STATES,
} from '#/db/schema.ts';
import { reads, writes } from '#/orpc.ts';
import { newCode } from './code.ts';

const ContactId = z.object({ contactId: z.string().min(1) });

const ContactLink = z.object({
  status: z.enum(LINK_STATUSES),
  source: z.enum(LINK_SOURCES).nullable(),
  sourceName: z.string(),
  connectedAt: z.date().nullable(),
  lastSentAt: z.date().nullable(),
  createdAt: z.date(),
  months: z.array(z.object({ month: z.string(), count: z.number() })),
});

const linkOf = async (tx: Tx, contactId: string) => {
  const [row] = await tx
    .select({
      id: contactLinks.id,
      status: contactLinks.status,
      source: contactLinks.source,
      sourceName: contactLinks.sourceName,
      connectedAt: contactLinks.connectedAt,
      lastSentAt: contactLinks.lastSentAt,
      createdAt: contactLinks.createdAt,
    })
    .from(contactLinks)
    .where(and(eq(contactLinks.contactType, 'company'), eq(contactLinks.contactId, contactId)))
    .limit(1);

  return row;
};

/** The last 12 months the member's system sent, newest first. */
const recentMonths = (tx: Tx, linkId: string) =>
  tx
    .select({
      month: sql<string>`to_char(${contactTouristCounts.month}, 'YYYY-MM')`,
      count: sql<number>`sum(${contactTouristCounts.count})`.mapWith(Number),
    })
    .from(contactTouristCounts)
    .where(eq(contactTouristCounts.linkId, linkId))
    .groupBy(contactTouristCounts.month)
    .orderBy(desc(contactTouristCounts.month))
    .limit(12);

const link = reads(PERMISSIONS.companies.view)
  .route({ method: 'GET', summary: "A member company's PMS or TMS connection, or null" })
  .input(ContactId)
  .output(ContactLink.nullable())
  .handler(async ({ input, context: { tx } }) => {
    const row = await linkOf(tx, input.contactId);

    if (!row) return null;

    const { id, ...rest } = row;

    return { ...rest, months: await recentMonths(tx, id) };
  });

const issueCode = writes(PERMISSIONS.companies.manage)
  .route({
    summary:
      'Make a connection code for a member company to paste into its PMS or TMS, shown once; the old one stops working',
  })
  .input(ContactId)
  .output(z.object({ code: z.string() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const [contact] = await tx
      .select({ contactId: contacts.contactId })
      .from(contacts)
      .where(and(eq(contacts.contactType, 'company'), eq(contacts.contactId, input.contactId)))
      .limit(1);

    if (!contact) throw new ORPCError('NOT_FOUND', { message: 'No such company' });

    const id = (await linkOf(tx, input.contactId))?.id ?? crypto.randomUUID();
    const { code, hash } = newCode(member.orgId, id);

    const reset = {
      codeHash: hash,
      status: 'issued' as const,
      sourceOrgId: null,
      expectedOrgId: null,
      codeSecretId: null,
      provisionState: null,
      provisionError: null,
    };

    await tx
      .insert(contactLinks)
      .values({
        id,
        orgId: member.orgId,
        contactType: 'company',
        contactId: input.contactId,
        createdBy: member.userId,
        ...reset,
      })
      .onConflictDoUpdate({ target: contactLinks.id, set: reset });

    return { code };
  });

const removeLink = writes(PERMISSIONS.companies.manage)
  .route({ summary: "Disconnect a member company's PMS or TMS and delete the counts it sent" })
  .input(ContactId)
  .output(z.object({ contactId: z.string() }))
  .handler(async ({ input, context: { tx } }) => {
    await tx
      .delete(contactLinks)
      .where(
        and(eq(contactLinks.contactType, 'company'), eq(contactLinks.contactId, input.contactId)),
      );

    return { contactId: input.contactId };
  });

const LinkRow = z.object({
  contactId: z.string(),
  name: z.string(),
  membershipTypeId: z.string(),
  status: z.enum(LINK_STATUSES).nullable(),
  source: z.enum(LINK_SOURCES).nullable(),
  sourceName: z.string().nullable(),
  lastSentAt: z.date().nullable(),
  workspaceUrl: z.string().nullable(),
  provisionState: z.enum(PROVISION_STATES).nullable(),
  provisionError: z.string().nullable(),
});

const links = reads(PERMISSIONS.companies.view)
  .route({ method: 'GET', summary: 'Member companies and their PMS or TMS connections' })
  .input(z.object({ search: z.string().trim().max(100).optional() }))
  .output(z.array(LinkRow))
  .handler(({ input, context: { tx } }) =>
    tx
      .select({
        contactId: contacts.contactId,
        name: contacts.name,
        membershipTypeId: contacts.membershipTypeId,
        status: contactLinks.status,
        source: contactLinks.source,
        sourceName: contactLinks.sourceName,
        lastSentAt: contactLinks.lastSentAt,
        workspaceUrl: contactLinks.workspaceUrl,
        provisionState: contactLinks.provisionState,
        provisionError: contactLinks.provisionError,
      })
      .from(contacts)
      .leftJoin(
        contactLinks,
        and(
          eq(contactLinks.contactType, contacts.contactType),
          eq(contactLinks.contactId, contacts.contactId),
        ),
      )
      .where(
        and(
          eq(contacts.contactType, 'company'),
          input.search ? ilike(contacts.name, `%${escapeLike(input.search)}%`) : undefined,
        ),
      )
      .orderBy(sql`${contactLinks.id} is null`, asc(contacts.name))
      .limit(100),
  );

export const linkProcedures = { link, links, issueCode, removeLink };

const MemberCountRow = z.object({
  month: z.number(),
  countryCode: z.string(),
  countryName: z.string(),
  membershipTypeId: z.string(),
  source: z.enum(LINK_SOURCES).nullable(),
  members: z.number(),
  count: z.number(),
});

/** Tourists the members' PMS and TMS counted in a year, by month, country, type and source. */
export const memberCounts = reads(PERMISSIONS.touristStatistics.view)
  .route({ method: 'GET', summary: "Tourists counted by members' PMS and TMS in a year" })
  .input(z.object({ year: z.coerce.number().int().min(2000).max(2100) }))
  .output(z.object({ rows: z.array(MemberCountRow), linkedMembers: z.number() }))
  .handler(async ({ input, context: { tx } }) => {
    const rows = await tx
      .select({
        month: sql<number>`extract(month from ${contactTouristCounts.month})`.mapWith(Number),
        countryCode: contactTouristCounts.countryCode,
        countryName: sql<string>`min(${contactTouristCounts.countryName})`,
        membershipTypeId: contacts.membershipTypeId,
        source: contactLinks.source,
        members: sql<number>`count(distinct ${contactLinks.id})`.mapWith(Number),
        count: sql<number>`sum(${contactTouristCounts.count})`.mapWith(Number),
      })
      .from(contactTouristCounts)
      .innerJoin(contactLinks, eq(contactLinks.id, contactTouristCounts.linkId))
      .innerJoin(
        contacts,
        and(
          eq(contacts.contactType, contactLinks.contactType),
          eq(contacts.contactId, contactLinks.contactId),
        ),
      )
      .where(
        and(
          gte(contactTouristCounts.month, `${input.year}-01-01`),
          lt(contactTouristCounts.month, `${input.year + 1}-01-01`),
        ),
      )
      .groupBy(
        contactTouristCounts.month,
        contactTouristCounts.countryCode,
        sql`case when ${contactTouristCounts.countryCode} = '' then lower(${contactTouristCounts.countryName}) end`,
        contacts.membershipTypeId,
        contactLinks.source,
      );

    const [linked] = await tx
      .select({ count: sql<number>`count(*)`.mapWith(Number) })
      .from(contactLinks)
      .where(eq(contactLinks.status, 'connected'));

    return { rows, linkedMembers: linked?.count ?? 0 };
  });
