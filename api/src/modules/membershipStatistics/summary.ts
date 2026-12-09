import { and, count, eq, isNotNull, ne, type SQL, sql, type SQLWrapper } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import {
  registrationReviews as reviews,
  websiteRegistrations as applications,
} from '#/db/schema.ts';
import {
  paymentStatus,
  registrationReviewLink,
  registrationStaffStatus,
  RegistrationStaffStatus,
  registrationStatus,
} from '#/modules/registrationReview/listFields.ts';
import { reads } from '#/orpc.ts';
import {
  currentMember,
  currentYear,
  MembershipTypeId,
  monthOf,
  registrationsOf,
  statisticsBranchIds,
  statisticsPermissions,
  SummaryInput,
  yearOf,
} from './contracts.ts';

const FIRST_GROWTH_YEAR = 2023;

export const ListStatus = z.enum([...RegistrationStaffStatus.options, 'draft']);

export const listStatus = sql<
  z.infer<typeof ListStatus>
>`coalesce(${registrationStaffStatus}, ${registrationStatus})`;

const Statistic = z.object({
  year: z.number(),
  members: z.number(),
  expired: z.number(),
  registrations: z.number(),
  byMembershipType: z.array(z.object({ membershipTypeId: MembershipTypeId, count: z.number() })),
  statuses: z.array(z.object({ month: z.number(), status: ListStatus, count: z.number() })),
  months: z.array(
    z.object({
      month: z.number(),
      joiningCount: z.number(),
      joiningAmount: z.number(),
      renewalCount: z.number(),
      renewalAmount: z.number(),
    }),
  ),
  years: z.array(z.object({ year: z.number(), newMembers: z.number(), totalMembers: z.number() })),
});

export const joiningPaid = ne(paymentStatus, 'unpaid');

const registrationMonth = monthOf(applications.createdAt);

const statusMonths = (tx: Tx, filter: SQL | undefined, year: number) =>
  tx
    .select({ month: registrationMonth, status: listStatus, count: count() })
    .from(applications)
    .leftJoin(reviews, registrationReviewLink)
    .where(and(filter, eq(yearOf(applications.createdAt), year)))
    .groupBy(registrationMonth, listStatus)
    .orderBy(registrationMonth, listStatus);

const paymentMonths = async (
  tx: Tx,
  condition: SQL | undefined,
  paidAt: SQLWrapper,
  fee: SQLWrapper,
) => {
  const month = monthOf(paidAt);

  const rows = await tx
    .select({
      month,
      count: count(),
      amount: sql<number>`coalesce(sum(${fee}), 0)`.mapWith(Number),
    })
    .from(applications)
    .innerJoin(reviews, registrationReviewLink)
    .where(condition)
    .groupBy(month);

  return new Map(rows.map((row) => [row.month, row]));
};

const membersByType = (tx: Tx, filter: SQL | undefined) =>
  tx
    .select({ membershipTypeId: applications.membershipTypeId, count: count() })
    .from(applications)
    .leftJoin(reviews, registrationReviewLink)
    .where(and(filter, currentMember))
    .groupBy(applications.membershipTypeId)
    .orderBy(applications.membershipTypeId);

const joinedByYear = async (tx: Tx, filter: SQL | undefined, lastYear: number) => {
  const joinYear = yearOf(reviews.paidAt);

  const rows = await tx
    .select({ year: joinYear, count: count() })
    .from(applications)
    .innerJoin(reviews, registrationReviewLink)
    .where(and(filter, joiningPaid, isNotNull(reviews.paidAt)))
    .groupBy(joinYear);

  const joinedThrough = (year: number) =>
    rows.reduce((total, row) => total + (row.year <= year ? row.count : 0), 0);

  return Array.from({ length: Math.max(0, lastYear - FIRST_GROWTH_YEAR + 1) }, (_, index) => {
    const year = FIRST_GROWTH_YEAR + index;

    return {
      year,
      newMembers: rows.find((row) => row.year === year)?.count ?? 0,
      totalMembers: joinedThrough(year),
    };
  });
};

export const summary = reads(statisticsPermissions)
  .route({ method: 'GET' })
  .input(SummaryInput)
  .output(Statistic)
  .handler(async ({ input, context: { tx, member } }) => {
    const year = input.year ?? currentYear();
    const branchIds = await statisticsBranchIds(tx, member, input.branchId);
    const filter = registrationsOf({ ...input, branchIds });
    const byMembershipType = await membersByType(tx, filter);

    const joining = await paymentMonths(
      tx,
      and(filter, joiningPaid, eq(yearOf(reviews.paidAt), year)),
      reviews.paidAt,
      reviews.joiningFee,
    );

    const renewal = await paymentMonths(
      tx,
      and(filter, eq(yearOf(reviews.renewedAt), year)),
      reviews.renewedAt,
      reviews.renewalFee,
    );

    return {
      year,
      members: byMembershipType.reduce((total, row) => total + row.count, 0),
      expired: await tx
        .select({ count: count() })
        .from(applications)
        .leftJoin(reviews, registrationReviewLink)
        .where(and(filter, eq(registrationStaffStatus, 'expired')))
        .then(([row]) => row?.count ?? 0),
      registrations: await tx.$count(applications, filter),
      byMembershipType,
      statuses: await statusMonths(tx, filter, year),
      months: Array.from({ length: 12 }, (_, index) => ({
        month: index + 1,
        joiningCount: joining.get(index + 1)?.count ?? 0,
        joiningAmount: joining.get(index + 1)?.amount ?? 0,
        renewalCount: renewal.get(index + 1)?.count ?? 0,
        renewalAmount: renewal.get(index + 1)?.amount ?? 0,
      })),
      years: await joinedByYear(tx, filter, currentYear()),
    };
  });
