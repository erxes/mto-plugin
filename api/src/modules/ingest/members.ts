import {
  compileFilter,
  escapeLike,
  type FilterFields,
  FilterParam,
} from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, desc, eq, ilike, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import {
  contactLinks,
  contacts,
  LINK_SOURCES,
  LINK_STATUSES,
  MEMBER_STATUSES,
  PROVISION_STATES,
  registrationReviews as reviews,
  websiteRegistrations as applications,
} from '#/db/schema.ts';
import {
  contactApplicationLink,
  registrationReviewLink,
  registrationStaffStatus,
} from '#/modules/registrationReview/listFields.ts';
import { reads, writes } from '#/orpc.ts';

const Member = z.object({
  id: z.string(),
  name: z.string(),
  membershipTypeId: z.string(),
  memberStatus: z.enum(MEMBER_STATUSES),
  source: z.enum(LINK_SOURCES).nullable(),
  status: z.enum(LINK_STATUSES),
  workspaceUrl: z.string().nullable(),
  provisionState: z.enum(PROVISION_STATES).nullable(),
  lastSentAt: z.date().nullable(),
  createdAt: z.date(),
});

const memberStatus = sql<(typeof MEMBER_STATUSES)[number]>`case
  when ${contactLinks.memberStatus} = 'pending' and ${registrationStaffStatus} = 'active' then 'approved'
  else ${contactLinks.memberStatus}
end`;

const columns = {
  id: contacts.contactId,
  name: contacts.name,
  membershipTypeId: contacts.membershipTypeId,
  memberStatus,
  source: contactLinks.source,
  status: contactLinks.status,
  workspaceUrl: contactLinks.workspaceUrl,
  provisionState: contactLinks.provisionState,
  lastSentAt: contactLinks.lastSentAt,
  createdAt: contactLinks.createdAt,
};

const FILTER_FIELDS = {
  'subject.name': { type: 'text', expr: contacts.name },
  'subject.memberStatus': { type: 'select', expr: memberStatus },
  'subject.membershipTypeId': { type: 'select', expr: contacts.membershipTypeId },
  'subject.source': { type: 'select', expr: contactLinks.source },
  'subject.createdAt': { type: 'date', expr: contactLinks.createdAt },
} satisfies FilterFields;

const companyLinks = and(
  eq(contactLinks.contactType, 'company'),
  eq(contacts.contactType, contactLinks.contactType),
  eq(contacts.contactId, contactLinks.contactId),
);

const members = reads(PERMISSIONS.companies.view)
  .route({
    method: 'GET',
    summary: 'Member companies on the network: their PMS or TMS link and its review',
  })
  .input(
    z.object({
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
      cursor: z.string().optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }),
  )
  .output(
    z.object({
      items: z.array(Member),
      nextCursor: z.string().nullable(),
      totalCount: z.number(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const condition = and(
      companyLinks,
      input.search ? ilike(contacts.name, `%${escapeLike(input.search)}%`) : undefined,
      compileFilter(FILTER_FIELDS, input.filter, { me: member.userId }),
    );

    const after = input.cursor
      ? sql`(${contactLinks.createdAt}, ${contactLinks.contactId}) < (select created_at, contact_id from ${contactLinks} where contact_type = 'company' and contact_id = ${input.cursor})`
      : undefined;

    const rows = await tx
      .select(columns)
      .from(contactLinks)
      .innerJoin(contacts, companyLinks)
      .leftJoin(applications, contactApplicationLink)
      .leftJoin(reviews, registrationReviewLink)
      .where(and(condition, after))
      .orderBy(desc(contactLinks.createdAt), desc(contactLinks.contactId))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit);

    const [counted] = await tx
      .select({ total: sql<number>`count(*)`.mapWith(Number) })
      .from(contactLinks)
      .innerJoin(contacts, companyLinks)
      .leftJoin(applications, contactApplicationLink)
      .leftJoin(reviews, registrationReviewLink)
      .where(condition);

    return {
      items,
      nextCursor: rows.length > input.limit ? (items.at(-1)?.id ?? null) : null,
      totalCount: counted?.total ?? 0,
    };
  });

const setMemberStatus = writes(PERMISSIONS.companies.manage)
  .route({ summary: 'Approve or suspend a member company on the network' })
  .input(z.object({ id: z.string().min(1), status: z.enum(['approved', 'suspended']) }))
  .output(z.object({ id: z.string(), memberStatus: z.enum(MEMBER_STATUSES) }))
  .handler(async ({ input, context: { tx, member } }) => {
    const [changed] = await tx
      .update(contactLinks)
      .set({ memberStatus: input.status })
      .where(and(eq(contactLinks.contactType, 'company'), eq(contactLinks.contactId, input.id)))
      .returning({ id: contactLinks.contactId, memberStatus: contactLinks.memberStatus });

    if (!changed) throw new ORPCError('NOT_FOUND', { message: 'No such member company' });

    const [company] = await tx
      .select({ name: contacts.name })
      .from(contacts)
      .where(and(eq(contacts.contactType, 'company'), eq(contacts.contactId, input.id)));

    await recordActivity(tx, member.userId, {
      record: 'company',
      recordId: input.id,
      name: company?.name ?? '',
      action: 'updated',
      summary: input.status === 'approved' ? 'Member approved' : 'Member suspended',
    });

    return changed;
  });

export const memberProcedures = { members, setMemberStatus };
