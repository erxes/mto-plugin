import type { PluginMember } from '@erxes/plugin-sdk';
import { textArray } from '@erxes/plugin-sdk/filter';
import { and, desc, eq, type SQL, sql } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { branches, websiteRegistrations } from '#/db/schema.ts';
import { managedBranches } from '#/modules/branches/managers.ts';
import { currentYear, yearOf } from '#/modules/membershipStatistics/contracts.ts';
import { year } from '#/modules/touristStatistics/contracts.ts';
import { reads } from '#/orpc.ts';
import { eventReadScope, readPermissions } from './event-access.ts';
import { Event } from './event-data.ts';
import { eventBranches, eventCollaborations, events } from './schema.ts';

const BranchEvent = Event.pick({
  id: true,
  titleEn: true,
  titleMn: true,
  startDate: true,
  endDate: true,
  status: true,
  visibility: true,
  branchAssociationId: true,
  branchName: true,
}).extend({
  audienceBranches: z.number(),
  collaboratingBranches: z.number(),
  collaboratingMembers: z.number(),
});

const countedBranchIds = async (tx: Tx, member: PluginMember) =>
  member.can(PERMISSIONS.events.view)
    ? null
    : (await managedBranches(tx, member.userId)).map(({ id }) => id);

const counted = (branchIds: string[] | null) =>
  branchIds === null ? sql`true` : sql`${eventBranches.branchId} = any(${textArray(branchIds)})`;

const countOf = (query: SQL) => sql<number>`(${query})`.mapWith(Number);

const eventRows = (tx: Tx, branchIds: string[] | null) =>
  tx
    .select({
      id: events.id,
      titleEn: events.titleEn,
      titleMn: events.titleMn,
      startDate: events.startDate,
      endDate: events.endDate,
      status: events.status,
      visibility: events.visibility,
      branchAssociationId: events.branchAssociationId,
      branchName: branches.name,
      audienceBranches: countOf(sql`select count(*) from ${eventBranches}
        where ${eventBranches.eventId} = ${events.id} and ${counted(branchIds)}`),
      collaboratingBranches: countOf(sql`select count(*) from ${eventBranches}
        where ${eventBranches.eventId} = ${events.id}
          and ${eventBranches.collaboratingAt} is not null and ${counted(branchIds)}`),
      collaboratingMembers: countOf(sql`select count(*) from ${eventCollaborations}
        join ${websiteRegistrations}
          on ${websiteRegistrations.id} = ${eventCollaborations.registrationId}
        where ${eventCollaborations.eventId} = ${events.id}
          and ${websiteRegistrations.archivedAt} is null
          and exists (
            select 1 from ${eventBranches}
            where ${eventBranches.eventId} = ${events.id}
              and ${eventBranches.branchId} = any(${websiteRegistrations.branchIds})
              and ${counted(branchIds)}
          )`),
    })
    .from(events)
    .leftJoin(branches, eq(events.branchAssociationId, branches.id));

export const branchSummary = reads(readPermissions)
  .route({ method: 'GET' })
  .input(
    z.strictObject({
      year: year.optional(),
      branchId: z.string().trim().min(1).optional(),
    }),
  )
  .output(z.object({ year: z.number(), events: z.array(BranchEvent) }))
  .handler(async ({ input, context: { tx, member } }) => {
    const eventYear = input.year ?? currentYear();
    const branchIds = await countedBranchIds(tx, member);

    const rows = await eventRows(tx, branchIds)
      .where(
        and(
          eventReadScope(tx, member),
          eq(yearOf(events.startDate), eventYear),
          input.branchId ? eq(events.branchAssociationId, input.branchId) : undefined,
        ),
      )
      .orderBy(desc(events.startDate), desc(events.id));

    return { year: eventYear, events: rows };
  });
