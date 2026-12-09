import type { PluginMember } from '@erxes/plugin-sdk';
import { textArray } from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, eq, isNull, sql, type SQLWrapper } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { branches, contacts, websiteRegistrations as applications } from '#/db/schema.ts';
import { managedBranches } from '#/modules/branches/managers.ts';
import {
  contactApplicationLink,
  registrationStaffStatus,
} from '#/modules/registrationReview/listFields.ts';
import { year } from '#/modules/touristStatistics/contracts.ts';

export const MembershipTypeId = z.enum(applications.membershipTypeId.enumValues);

export const SummaryInput = z.object({
  year: year.optional(),
  membershipTypeId: MembershipTypeId.optional(),
  branchId: z.string().trim().min(1).optional(),
});

const TIME_ZONE = 'Asia/Ulaanbaatar';
const yearFormat = new Intl.DateTimeFormat('en', { timeZone: TIME_ZONE, year: 'numeric' });

export const currentYear = () => Number(yearFormat.format(new Date()));

const local = (column: SQLWrapper) => sql`(${column} at time zone ${sql.raw(`'${TIME_ZONE}'`)})`;

export const yearOf = (column: SQLWrapper) =>
  sql<number>`extract(year from ${local(column)})`.mapWith(Number);

/** The day `column` falls on in Ulaanbaatar. */
export const dateOf = (column: SQLWrapper) => sql`${local(column)}::date`;

export const monthOf = (column: SQLWrapper) =>
  sql<number>`extract(month from ${local(column)})`.mapWith(Number);

const inBranches = (branchIds: string[]) => sql`(
  ${applications.branchIds} && ${textArray(branchIds)}
  or (
    cardinality(${applications.branchIds}) = 0
    and exists (
      select 1 from ${contacts}
      where ${contactApplicationLink} and ${contacts.branchId} = any(${textArray(branchIds)})
    )
  )
)`;

export const statisticsPermissions = [
  PERMISSIONS.registrations.view,
  PERMISSIONS.branchStatistics.view,
];

export const statisticsBranchIds = async (
  tx: Tx,
  member: PluginMember,
  branchId: string | undefined,
) => {
  if (member.can(PERMISSIONS.registrations.view)) return branchId ? [branchId] : undefined;

  const managed =
    'plugin' in member ? [] : (await managedBranches(tx, member.userId)).map(({ id }) => id);

  if (branchId && !managed.includes(branchId))
    throw new ORPCError('FORBIDDEN', {
      message: 'You can only see the branch associations you manage',
    });

  return branchId ? [branchId] : managed;
};

export const registrationsOf = ({
  membershipTypeId,
  branchIds,
}: Pick<z.infer<typeof SummaryInput>, 'membershipTypeId'> & { branchIds?: string[] }) =>
  and(
    isNull(applications.archivedAt),
    membershipTypeId ? eq(applications.membershipTypeId, membershipTypeId) : undefined,
    branchIds ? (branchIds.length ? inBranches(branchIds) : sql`false`) : undefined,
  );

export const currentMember = sql<boolean>`(${registrationStaffStatus} = 'active')`;

const chosenBranchIds = sql`case
  when cardinality(${applications.branchIds}) > 0 then ${applications.branchIds}
  else array_remove(array[${contacts.branchId}], null)
end`;

export const memberBranchIds = sql<string[]>`array(
  select ${branches.id} from ${branches}
  where ${branches.id} = any(${chosenBranchIds})
  order by array_position(${chosenBranchIds}, ${branches.id})
)`;
