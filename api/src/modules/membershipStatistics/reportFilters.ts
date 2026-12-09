import type { PluginMember } from '@erxes/plugin-sdk';
import { and, eq, sql, type SQLWrapper } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '#/db/client.ts';
import { BRANCH_CATEGORIES, branches } from '#/db/schema.ts';
import {
  RegistrationStaffStatus,
  registrationStaffStatus,
} from '#/modules/registrationReview/listFields.ts';
import { dateOf, statisticsBranchIds, yearOf } from './contracts.ts';

export const ReportKind = z.enum(['new', 'renewal']);

/** The membership report's filters beyond year, month, type, branch and contact type. */
export const ReportFilters = {
  status: RegistrationStaffStatus.optional(),
  branchCategory: z.enum(BRANCH_CATEGORIES).optional(),
  kind: ReportKind.optional(),
  /** The first day counted, in place of the year. */
  from: z.iso.date().optional(),
  /** The last day counted, in place of the year. */
  to: z.iso.date().optional(),
};

export interface ReportPeriod {
  year: number;
  from?: string;
  to?: string;
}

/** Whether `at` falls within the chosen days, both ends included, or else in the year. */
export const inPeriod = (at: SQLWrapper, { year, from, to }: ReportPeriod) =>
  from || to
    ? and(
        from ? sql`${dateOf(at)} >= ${from}::date` : undefined,
        to ? sql`${dateOf(at)} <= ${to}::date` : undefined,
      )
    : eq(yearOf(at), year);

/**
 * The branches the report counts: the caller's (every branch, or a manager's own), narrowed to
 * one category when asked. `undefined` means every registration, whatever its branch.
 */
export const reportBranchIds = async (
  tx: Tx,
  member: PluginMember,
  input: { branchId?: string; branchCategory?: (typeof BRANCH_CATEGORIES)[number] },
) => {
  const allowed = await statisticsBranchIds(tx, member, input.branchId);

  if (!input.branchCategory) return allowed;

  const inCategory = (
    await tx
      .select({ id: branches.id })
      .from(branches)
      .where(eq(branches.category, input.branchCategory))
      .orderBy(branches.id)
  ).map(({ id }) => id);

  return allowed ? allowed.filter((id) => inCategory.includes(id)) : inCategory;
};

export const staffStatusIs = (status: z.infer<typeof RegistrationStaffStatus> | undefined) =>
  status ? eq(registrationStaffStatus, status) : undefined;

export const ofKind =
  (kind: z.infer<typeof ReportKind> | undefined) =>
  <T extends { kind: z.infer<typeof ReportKind> }>(items: T[]) =>
    kind ? items.filter((item) => item.kind === kind) : items;
