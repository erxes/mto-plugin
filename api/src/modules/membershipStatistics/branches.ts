import { textArray } from '@erxes/plugin-sdk/filter';
import { and, inArray, type SQL, sql, type SQLWrapper } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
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
  statisticsBranchIds,
  statisticsPermissions,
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

const branchRows = (tx: Tx, filter: SQL | undefined, year: number, branchIds?: string[]) => {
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
    .where(branchIds ? inArray(branches.id, branchIds) : undefined)
    .groupBy(branches.id, branches.name)
    .orderBy(branches.name);
};

const memberRows = (tx: Tx, filter: SQL | undefined, branchIds?: string[]) =>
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
      and(
        filter,
        currentMember,
        branchIds ? sql`${memberBranchIds} && ${textArray(branchIds)}` : undefined,
      ),
    )
    .orderBy(registrationDisplayName, applications.id);

export const branchSummary = reads(statisticsPermissions)
  .route({ method: 'GET' })
  .input(SummaryInput)
  .output(BranchStatistic)
  .handler(async ({ input, context: { tx, member } }) => {
    const year = input.year ?? currentYear();
    const branchIds = await statisticsBranchIds(tx, member, input.branchId);
    const filter = registrationsOf({ ...input, branchIds });

    return {
      year,
      branches: await branchRows(tx, filter, year, branchIds),
      members: await memberRows(tx, filter, branchIds),
    };
  });
