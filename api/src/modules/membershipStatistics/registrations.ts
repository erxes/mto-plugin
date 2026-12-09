import { and, asc, eq, type SQL, type SQLWrapper, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  contacts,
  registrationReviews as reviews,
  websiteRegistrations as applications,
} from '#/db/schema.ts';
import {
  contactApplicationLink,
  registrationDisplayName,
  registrationReviewLink,
  registrationStaffStatus,
} from '#/modules/registrationReview/listFields.ts';
import { reads } from '#/orpc.ts';
import {
  currentMember,
  currentYear,
  memberBranchIds,
  MembershipTypeId,
  monthOf,
  registrationsOf,
  statisticsBranchIds,
  statisticsPermissions,
  SummaryInput,
  yearOf,
} from './contracts.ts';
import { joiningPaid, ListStatus, listStatus } from './summary.ts';

const LIMIT = 500;

const Month = z.number().int().min(1).max(12);

const Count = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('members'), membershipTypeId: MembershipTypeId.optional() }),
  z.object({ kind: z.literal('expired') }),
  z.object({ kind: z.literal('registrations') }),
  z.object({ kind: z.literal('statuses'), month: Month.optional(), status: ListStatus.optional() }),
  z.object({ kind: z.literal('joining'), month: Month.optional() }),
  z.object({ kind: z.literal('renewal'), month: Month.optional() }),
  z.object({
    kind: z.literal('branch'),
    branchId: z.string().trim().min(1),
    measure: z.enum(['registrations', 'members', 'newMembers', 'renewals']),
  }),
]);

const Row = z.object({
  id: z.string(),
  displayName: z.string(),
  membershipTypeId: MembershipTypeId,
  status: ListStatus,
  paidAt: z.date().nullable(),
  renewedAt: z.date().nullable(),
});

const inMonth = (column: SQLWrapper, year: number, month?: number) =>
  and(eq(yearOf(column), year), month === undefined ? undefined : eq(monthOf(column), month));

const branchMeasure = (
  measure: 'registrations' | 'members' | 'newMembers' | 'renewals',
  year: number,
) => {
  if (measure === 'registrations') return eq(yearOf(applications.createdAt), year);

  if (measure === 'members') return currentMember;

  if (measure === 'newMembers') return and(joiningPaid, eq(yearOf(reviews.paidAt), year));

  return eq(yearOf(reviews.renewedAt), year);
};

const conditionOf = (count: z.infer<typeof Count>, year: number): SQL | undefined => {
  switch (count.kind) {
    case 'members':
      return and(
        currentMember,
        count.membershipTypeId
          ? eq(applications.membershipTypeId, count.membershipTypeId)
          : undefined,
      );
    case 'expired':
      return eq(registrationStaffStatus, 'expired');
    case 'registrations':
      return undefined;
    case 'statuses':
      return and(
        inMonth(applications.createdAt, year, count.month),
        count.status ? eq(listStatus, count.status) : undefined,
      );
    case 'joining':
      return and(joiningPaid, inMonth(reviews.paidAt, year, count.month));
    case 'renewal':
      return inMonth(reviews.renewedAt, year, count.month);
    case 'branch':
      return and(
        sql`${count.branchId} = any(${memberBranchIds})`,
        branchMeasure(count.measure, year),
      );
  }
};

export const registrations = reads(statisticsPermissions)
  .route({ method: 'GET' })
  .input(SummaryInput.extend({ count: Count }))
  .output(z.object({ items: z.array(Row), truncated: z.boolean() }))
  .handler(async ({ input, context: { tx, member } }) => {
    const year = input.year ?? currentYear();
    const branchIds = await statisticsBranchIds(tx, member, input.branchId);

    if (input.count.kind === 'branch') {
      await statisticsBranchIds(tx, member, input.count.branchId);
    }

    const rows = await tx
      .select({
        id: applications.id,
        displayName: registrationDisplayName,
        membershipTypeId: applications.membershipTypeId,
        status: listStatus,
        paidAt: reviews.paidAt,
        renewedAt: reviews.renewedAt,
      })
      .from(applications)
      .leftJoin(reviews, registrationReviewLink)
      .leftJoin(contacts, contactApplicationLink)
      .where(and(registrationsOf({ ...input, branchIds }), conditionOf(input.count, year)))
      .orderBy(asc(registrationDisplayName), asc(applications.id))
      .limit(LIMIT + 1);

    return { items: rows.slice(0, LIMIT), truncated: rows.length > LIMIT };
  });
