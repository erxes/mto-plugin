import { and, eq, type SQL, sql, type SQLWrapper } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import {
  branches,
  contacts,
  registrationReviews as reviews,
  websiteRegistrations as applications,
} from '#/db/schema.ts';
import {
  contactApplicationLink,
  paymentStatus,
  registrationDisplayName,
  registrationReviewLink,
} from '#/modules/registrationReview/listFields.ts';
import { reads } from '#/orpc.ts';
import {
  currentMember,
  currentYear,
  memberBranchIds,
  registrationsOf,
  SummaryInput,
  yearOf,
} from './contracts.ts';

const BranchRow = createSelectSchema(branches).pick({ id: true, name: true }).extend({
  registrations: z.number(),
  members: z.number(),
  newMembers: z.number(),
  renewals: z.number(),
  paidAmount: z.number(),
  lastPaidAt: z.date().nullable(),
});

const MemberRow = createSelectSchema(applications)
  .pick({ id: true, membershipTypeId: true })
  .extend({ displayName: z.string(), branchIds: z.array(z.string()) });

const BranchStatistic = z.object({
  year: z.number(),
  branches: z.array(BranchRow),
  members: z.array(MemberRow),
});

const registrationRows = (tx: Tx, filter: SQL | undefined, year: number) =>
  tx
    .select({
      branchIds: memberBranchIds.as('branch_ids'),
      registered: sql<boolean>`${yearOf(applications.createdAt)} = ${year}`.as('registered'),
      member: currentMember.as('member'),
      joined: sql<boolean>`${paymentStatus} <> 'unpaid' and ${yearOf(reviews.paidAt)} = ${year}`.as(
        'joined',
      ),
      renewed: sql<boolean>`${yearOf(reviews.renewedAt)} = ${year}`.as('renewed'),
      joiningFee: reviews.joiningFee,
      renewalFee: reviews.renewalFee,
      paidAt: reviews.paidAt,
      renewedAt: reviews.renewedAt,
    })
    .from(applications)
    .leftJoin(reviews, registrationReviewLink)
    .leftJoin(contacts, contactApplicationLink)
    .where(filter)
    .as('registrations');

const counted = (condition: SQLWrapper) =>
  sql<number>`count(*) filter (where ${condition})`.mapWith(Number);

const branchRows = (tx: Tx, filter: SQL | undefined, year: number, branchId?: string) => {
  const rows = registrationRows(tx, filter, year);

  return tx
    .select({
      id: branches.id,
      name: branches.name,
      registrations: counted(rows.registered),
      members: counted(rows.member),
      newMembers: counted(rows.joined),
      renewals: counted(rows.renewed),
      paidAmount: sql<number>`coalesce(sum(${rows.joiningFee}) filter (where ${rows.joined}), 0)
        + coalesce(sum(${rows.renewalFee}) filter (where ${rows.renewed}), 0)`.mapWith(Number),
      lastPaidAt: sql<Date | null>`greatest(
        max(${rows.paidAt}) filter (where ${rows.joined}),
        max(${rows.renewedAt}) filter (where ${rows.renewed})
      )`.mapWith(reviews.paidAt),
    })
    .from(branches)
    .leftJoin(rows, sql`${branches.id} = any(${rows.branchIds})`)
    .where(branchId ? eq(branches.id, branchId) : undefined)
    .groupBy(branches.id, branches.name)
    .orderBy(branches.name);
};

const memberRows = (tx: Tx, filter: SQL | undefined, branchId?: string) =>
  tx
    .select({
      id: applications.id,
      membershipTypeId: applications.membershipTypeId,
      displayName: registrationDisplayName,
      branchIds: memberBranchIds,
    })
    .from(applications)
    .leftJoin(reviews, registrationReviewLink)
    .leftJoin(contacts, contactApplicationLink)
    .where(
      and(filter, currentMember, branchId ? sql`${branchId} = any(${memberBranchIds})` : undefined),
    )
    .orderBy(registrationDisplayName, applications.id);

export const branchSummary = reads(PERMISSIONS.registrations.view)
  .route({ method: 'GET' })
  .input(SummaryInput.extend({ branchId: z.string().optional() }))
  .output(BranchStatistic)
  .handler(async ({ input, context: { tx } }) => {
    const year = input.year ?? currentYear();
    const filter = registrationsOf(input.membershipTypeId);

    return {
      year,
      branches: await branchRows(tx, filter, year, input.branchId),
      members: await memberRows(tx, filter, input.branchId),
    };
  });
