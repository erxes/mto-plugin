import { ORPCError } from '@orpc/server';
import { and, eq, exists, inArray, isNotNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { type Tx, withOrg } from '#/db/client.ts';
import { branches } from '#/db/schema.ts';
import {
  eventBranches,
  eventCollaborations,
  events as eventRows,
} from '#/modules/events/schema.ts';
import { pageOutput, recordId } from './contracts.ts';
import {
  branchAccounts,
  customer,
  CustomerEvent,
  Filters,
  listEvents,
  memberRegistration,
  privateEvent,
} from './events.ts';

const audienceOf = async (orgId: string, customerId: string) => {
  const accountIds = (await branchAccounts(orgId, customerId)).map(({ id }) => id);

  return withOrg(orgId, async (tx) => {
    const registration = await memberRegistration(tx, customerId);
    const branchIds = [...new Set([...accountIds, ...(registration?.branchIds ?? [])])];

    const visible = await tx
      .select({ id: branches.id, name: branches.name })
      .from(branches)
      .where(inArray(branches.id, branchIds))
      .orderBy(branches.name, branches.id);

    return { accountIds, registration, branches: visible };
  });
};

const isPrivateFor = async (tx: Tx, eventId: string, branchIds: string[]) => {
  const [event] = await tx
    .select({ id: eventRows.id })
    .from(eventRows)
    .where(and(eq(eventRows.id, eventId), privateEvent(tx, branchIds)))
    .limit(1);

  return Boolean(event);
};

const branchCollaboration = (tx: Tx, branchIds: string[]) =>
  exists(
    tx
      .select({ id: eventBranches.eventId })
      .from(eventBranches)
      .where(
        and(
          eq(eventBranches.eventId, eventRows.id),
          inArray(eventBranches.branchId, branchIds),
          isNotNull(eventBranches.collaboratingAt),
        ),
      ),
  );

const memberCollaboration = (tx: Tx, registrationId: string) =>
  exists(
    tx
      .select({ id: eventCollaborations.eventId })
      .from(eventCollaborations)
      .where(
        and(
          eq(eventCollaborations.eventId, eventRows.id),
          eq(eventCollaborations.registrationId, registrationId),
        ),
      ),
  );

export const customerPrivateEvents = customer
  .route({ method: 'GET', path: '/me/private-events' })
  .input(Filters)
  .output(
    pageOutput(CustomerEvent.extend({ collaborating: z.boolean() })).extend({
      branches: z.array(z.object({ id: z.string(), name: z.string() })),
    }),
  )
  .handler(
    async ({
      input,
      context: {
        customer: { orgId, customerId },
      },
    }) => {
      const { accountIds, registration, branches: visible } = await audienceOf(orgId, customerId);
      const branchIds = visible.map(({ id }) => id);

      if (!branchIds.length) return { items: [], nextCursor: null, branches: [] };

      const { items, nextCursor } = await listEvents(input, orgId, (tx) =>
        privateEvent(tx, branchIds),
      );

      const collaborations = items.length
        ? await withOrg(orgId, (tx) =>
            tx
              .select({ id: eventRows.id })
              .from(eventRows)
              .where(
                and(
                  inArray(
                    eventRows.id,
                    items.map(({ id }) => id),
                  ),
                  or(
                    branchCollaboration(tx, accountIds),
                    registration && memberCollaboration(tx, registration.id),
                  ),
                ),
              ),
          )
        : [];

      const collaborating = new Set(collaborations.map(({ id }) => id));

      return {
        items: items.map(({ image, ...event }) => ({
          ...event,
          hasImage: Boolean(image),
          collaborating: collaborating.has(event.id),
        })),
        nextCursor,
        branches: visible,
      };
    },
  );

export const customerEventCollaboration = customer
  .route({ method: 'POST', path: '/me/private-events/{id}/collaboration' })
  .input(z.object({ id: recordId, collaborating: z.boolean() }))
  .output(z.object({ collaborating: z.boolean() }))
  .handler(
    async ({
      input,
      context: {
        customer: { orgId, customerId },
      },
    }) => {
      const { accountIds, registration, branches: visible } = await audienceOf(orgId, customerId);
      const branchIds = visible.map(({ id }) => id);

      const saved = await withOrg(orgId, async (tx) => {
        if (!(await isPrivateFor(tx, input.id, branchIds))) return false;

        if (accountIds.length) {
          await tx
            .update(eventBranches)
            .set({
              collaboratingAt: input.collaborating
                ? sql`coalesce(${eventBranches.collaboratingAt}, now())`
                : null,
            })
            .where(
              and(eq(eventBranches.eventId, input.id), inArray(eventBranches.branchId, accountIds)),
            );
        }

        if (registration && input.collaborating) {
          if (await isPrivateFor(tx, input.id, registration.branchIds)) {
            await tx
              .insert(eventCollaborations)
              .values({ orgId, eventId: input.id, registrationId: registration.id })
              .onConflictDoNothing();
          }
        } else if (registration) {
          await tx
            .delete(eventCollaborations)
            .where(
              and(
                eq(eventCollaborations.eventId, input.id),
                eq(eventCollaborations.registrationId, registration.id),
              ),
            );
        }

        return true;
      });

      if (!saved) throw new ORPCError('NOT_FOUND', { message: 'Event not found' });

      return { collaborating: input.collaborating };
    },
  );
