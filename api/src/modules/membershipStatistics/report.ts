import { and, count, eq, inArray, isNotNull, isNull, lte, ne, type SQL, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import {
  CONTACT_TYPES,
  contacts,
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  registrationReviews as reviews,
  websiteRegistrations as applications,
} from '#/db/schema.ts';
import {
  contactApplicationLink,
  paymentStatus,
  registrationDisplayName,
  registrationReviewLink,
  RegistrationStaffStatus,
  registrationStaffStatus,
  registrationStatus,
} from '#/modules/registrationReview/listFields.ts';
import { renewalDueBy } from '#/modules/registrationReview/membershipTerm.ts';
import { listRegistrationFees } from '#/modules/settings/fees.ts';
import { mtoSettings } from '#/modules/settings/schema.ts';
import { reads } from '#/orpc.ts';
import {
  currentYear,
  MembershipTypeId,
  monthOf,
  registrationsOf,
  statisticsBranchIds,
  statisticsPermissions,
  SummaryInput,
  yearOf,
} from './contracts.ts';

const ContactType = z.enum(CONTACT_TYPES);
const Kind = z.enum(['new', 'renewal']);
const IssueStatus = z.enum(['rejected', 'materials_ended', 'suspended']);

type MembershipType = z.infer<typeof MembershipTypeId>;

type Kind = z.infer<typeof Kind>;

const ReportInput = SummaryInput.extend({
  month: z.coerce.number().int().min(1).max(12).optional(),
  contactType: ContactType.optional(),
});

const Tally = z.object({
  approvedCount: z.number(),
  approvedAmount: z.number(),
  pendingCount: z.number(),
  pendingAmount: z.number(),
  issueCount: z.number(),
});

const Report = z.object({
  year: z.number(),
  month: z.number().nullable(),
  membershipTypes: z.array(
    z.object({ membershipTypeId: MembershipTypeId, contactType: ContactType, unitFee: z.number() }),
  ),
  rows: z.array(
    Tally.extend({ month: z.number(), membershipTypeId: MembershipTypeId, kind: Kind }),
  ),
  issues: z.array(
    z.object({
      id: z.string(),
      month: z.number(),
      membershipTypeId: MembershipTypeId,
      kind: Kind,
      displayName: z.string(),
      status: IssueStatus,
      reason: z.string().nullable(),
    }),
  ),
  statuses: z.array(
    z.object({
      membershipTypeId: MembershipTypeId,
      status: RegistrationStaffStatus,
      count: z.number(),
    }),
  ),
  totals: z.object({
    paidAmount: z.number(),
    joiningAmount: z.number(),
    joinedCount: z.number(),
    renewalAmount: z.number(),
    renewedCount: z.number(),
  }),
});

type Row = z.infer<typeof Report>['rows'][number];

const membershipTypesOf = (input: z.infer<typeof ReportInput>, fees: Map<string, number>) =>
  CONTACT_TYPES.flatMap((contactType) =>
    REGISTRATION_MEMBERSHIP_TYPE_IDS[contactType]
      .filter(
        (membershipTypeId) =>
          (!input.contactType || input.contactType === contactType) &&
          (!input.membershipTypeId || input.membershipTypeId === membershipTypeId),
      )
      .map((membershipTypeId) => ({
        membershipTypeId,
        contactType,
        unitFee: fees.get(membershipTypeId) ?? 0,
      })),
  );

const annualFees = async (tx: Tx) => {
  const [settings] = await tx
    .select({ registrationFees: mtoSettings.registrationFees })
    .from(mtoSettings)
    .limit(1);

  return new Map(
    listRegistrationFees(settings?.registrationFees ?? {})
      .filter(({ oneTime }) => !oneTime)
      .map(({ membershipTypeId, amount }) => [membershipTypeId, amount]),
  );
};

const feeOf = (fees: Map<string, number>) =>
  sql<number>`case ${applications.membershipTypeId} ${sql.join(
    [...fees].map(([type, amount]) => sql`when ${type} then ${amount}::integer`),
    sql` `,
  )} else 0 end`;

type Stage = 'approved' | 'pending';

interface TallySpec {
  kind: Kind;
  stage: Stage;
  where: SQL | undefined;
  at: SQL;
  amount: SQL;
}

const tally = (tx: Tx, { where, at, amount }: TallySpec, year: number) => {
  const month = monthOf(at);

  return tx
    .select({
      month,
      membershipTypeId: applications.membershipTypeId,
      count: count(),
      amount: sql<number>`coalesce(sum(${amount}), 0)`.mapWith(Number),
    })
    .from(applications)
    .leftJoin(reviews, registrationReviewLink)
    .where(and(where, eq(yearOf(at), year)))
    .groupBy(month, applications.membershipTypeId);
};

/** The day after a term ends, when its renewal falls due. */
const renewalDueAt = sql`(${reviews.membershipValidUntil} + interval '1 second')`;

/** An existing member (joining fee settled) renews; anyone else is new. */
const kindOf = sql<Kind>`case when ${paymentStatus} <> 'unpaid' then 'renewal' else 'new' end`;

const awaitingFirstPayment = and(
  inArray(registrationStatus, ['admin_pending', 'ceo_pending', 'payment_pending']),
  isNull(reviews.manualStatus),
);

const renewalOutstanding = (now: Date) =>
  and(
    eq(applications.status, 'submitted'),
    isNotNull(reviews.ceoApprovedAt),
    ne(paymentStatus, 'unpaid'),
    isNull(reviews.rejectedAt),
    isNull(reviews.holdStatus),
    lte(reviews.membershipValidUntil, renewalDueBy(now)),
  );

const tallySpecs = (filter: SQL | undefined, fee: SQL): TallySpec[] => [
  {
    kind: 'new',
    stage: 'approved',
    where: and(filter, ne(paymentStatus, 'unpaid')),
    at: sql`${reviews.paidAt}`,
    amount: sql`${reviews.joiningFee}`,
  },
  {
    kind: 'renewal',
    stage: 'approved',
    where: filter,
    at: sql`${reviews.renewedAt}`,
    amount: sql`${reviews.renewalFee}`,
  },
  {
    kind: 'new',
    stage: 'pending',
    where: and(filter, awaitingFirstPayment),
    at: sql`${applications.createdAt}`,
    amount: sql`coalesce(${reviews.joiningFee}, ${fee})`,
  },
  {
    kind: 'renewal',
    stage: 'pending',
    where: and(filter, renewalOutstanding(new Date())),
    at: renewalDueAt,
    amount: fee,
  },
];

const emptyRow = (month: number, membershipTypeId: MembershipType, kind: Kind): Row => ({
  month,
  membershipTypeId,
  kind,
  approvedCount: 0,
  approvedAmount: 0,
  pendingCount: 0,
  pendingAmount: 0,
  issueCount: 0,
});

const tallies = async (
  tx: Tx,
  filter: SQL | undefined,
  year: number,
  fees: Map<string, number>,
) => {
  const rows = new Map<string, Row>();

  const rowOf = (month: number, membershipTypeId: MembershipType, kind: Kind) => {
    const key = `${month}:${membershipTypeId}:${kind}`;
    const row = rows.get(key) ?? emptyRow(month, membershipTypeId, kind);

    rows.set(key, row);

    return row;
  };

  const specs = tallySpecs(filter, feeOf(fees));
  const results = await Promise.all(specs.map((spec) => tally(tx, spec, year)));

  for (const [index, spec] of specs.entries()) {
    for (const group of results[index] ?? []) {
      const row = rowOf(group.month, group.membershipTypeId, spec.kind);

      row[`${spec.stage}Count`] += group.count;
      row[`${spec.stage}Amount`] += group.amount;
    }
  }

  return { rows, rowOf };
};

const issueRows = (tx: Tx, filter: SQL | undefined, year: number) => {
  const at = sql`case when ${reviews.rejectedAt} is not null then ${reviews.rejectedAt} else ${reviews.updatedAt} end`;

  return tx
    .select({
      id: applications.id,
      month: monthOf(at),
      membershipTypeId: applications.membershipTypeId,
      kind: kindOf,
      displayName: registrationDisplayName,
      status: sql<z.infer<typeof IssueStatus>>`coalesce(${reviews.holdStatus}, 'rejected')`,
      reason: reviews.rejectionReason,
    })
    .from(applications)
    .innerJoin(reviews, registrationReviewLink)
    .leftJoin(contacts, contactApplicationLink)
    .where(
      and(
        filter,
        eq(applications.status, 'submitted'),
        sql`(${reviews.rejectedAt} is not null or ${reviews.holdStatus} is not null)`,
        eq(yearOf(at), year),
      ),
    )
    .orderBy(monthOf(at), registrationDisplayName, applications.id);
};

const statusRows = (tx: Tx, filter: SQL | undefined) =>
  tx
    .select({
      membershipTypeId: applications.membershipTypeId,
      status: sql<z.infer<typeof RegistrationStaffStatus>>`${registrationStaffStatus}`,
      count: count(),
    })
    .from(applications)
    .leftJoin(reviews, registrationReviewLink)
    .where(and(filter, isNotNull(registrationStaffStatus)))
    .groupBy(applications.membershipTypeId, registrationStaffStatus)
    .orderBy(applications.membershipTypeId);

const totalsOf = (rows: Row[]) => {
  const sum = (kind: Kind, field: 'approvedCount' | 'approvedAmount') =>
    rows.reduce((total, row) => total + (row.kind === kind ? row[field] : 0), 0);

  const joiningAmount = sum('new', 'approvedAmount');
  const renewalAmount = sum('renewal', 'approvedAmount');

  return {
    paidAmount: joiningAmount + renewalAmount,
    joiningAmount,
    joinedCount: sum('new', 'approvedCount'),
    renewalAmount,
    renewedCount: sum('renewal', 'approvedCount'),
  };
};

export const report = reads(statisticsPermissions)
  .route({ method: 'GET', summary: 'Membership status report by type, new and renewal' })
  .input(ReportInput)
  .output(Report)
  .handler(async ({ input, context: { tx, member } }) => {
    const year = input.year ?? currentYear();
    const month = input.month ?? null;
    const branchIds = await statisticsBranchIds(tx, member, input.branchId);

    const filter = and(
      registrationsOf({ ...input, branchIds }),
      input.contactType ? eq(applications.contactType, input.contactType) : undefined,
    );

    const fees = await annualFees(tx);
    const { rows, rowOf } = await tallies(tx, filter, year, fees);
    const issues = await issueRows(tx, filter, year);

    for (const issue of issues) rowOf(issue.month, issue.membershipTypeId, issue.kind).issueCount++;

    const inMonth = <T extends { month: number }>(items: T[]) =>
      month ? items.filter((item) => item.month === month) : items;

    const yearRows = [...rows.values()].toSorted((a, b) => a.month - b.month);

    return {
      year,
      month,
      membershipTypes: membershipTypesOf(input, fees),
      rows: inMonth(yearRows),
      issues: inMonth(issues),
      statuses: await statusRows(tx, filter),
      totals: totalsOf(yearRows),
    };
  });
