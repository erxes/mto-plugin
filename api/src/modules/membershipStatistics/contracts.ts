import { and, eq, isNull, sql, type SQLWrapper } from 'drizzle-orm';
import { z } from 'zod';
import { branches, contacts, websiteRegistrations as applications } from '#/db/schema.ts';
import { registrationStaffStatus } from '#/modules/registrationReview/listFields.ts';
import { year } from '#/modules/touristStatistics/contracts.ts';

export const MembershipTypeId = z.enum(applications.membershipTypeId.enumValues);

export const SummaryInput = z.object({
  year: year.optional(),
  membershipTypeId: MembershipTypeId.optional(),
});

const TIME_ZONE = 'Asia/Ulaanbaatar';
const yearFormat = new Intl.DateTimeFormat('en', { timeZone: TIME_ZONE, year: 'numeric' });

export const currentYear = () => Number(yearFormat.format(new Date()));

const local = (column: SQLWrapper) => sql`(${column} at time zone ${sql.raw(`'${TIME_ZONE}'`)})`;

export const yearOf = (column: SQLWrapper) =>
  sql<number>`extract(year from ${local(column)})`.mapWith(Number);

export const monthOf = (column: SQLWrapper) =>
  sql<number>`extract(month from ${local(column)})`.mapWith(Number);

export const registrationsOf = (membershipTypeId?: z.infer<typeof MembershipTypeId>) =>
  and(
    isNull(applications.archivedAt),
    membershipTypeId ? eq(applications.membershipTypeId, membershipTypeId) : undefined,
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
