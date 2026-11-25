import { compileFilter, escapeLike, FilterParam } from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import { reads, writes } from '#/orpc.ts';
import {
  assertManagedBranch,
  branchForNewEvent,
  eventAccess,
  eventReadScope,
  eventWriteBranches,
  eventWritePermissions,
  eventWriteScope,
} from './event-access.ts';
import {
  Event,
  EventId,
  EventInput,
  assertBranch,
  assertEventDetails,
  assignCategories,
  filterFields,
  loadEvent,
  lockEvent,
  selectEvents,
} from './event-data.ts';
import { eventReviewProcedures } from './event-review.ts';
import { enforceStatus, sameCategories, statusAfterEdit } from './event-status.ts';
import { events } from './schema.ts';

const readPermissions = [PERMISSIONS.events.view, PERMISSIONS.events.branchManage];

const list = reads(readPermissions)
  .route({
    method: 'GET',
    summary:
      'List the events you can see, newest start first, by English or Mongolian title or location',
  })
  .input(
    z.object({
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
      cursor: z.string().optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }),
  )
  .output(
    z.object({ items: z.array(Event), nextCursor: z.string().nullable(), totalCount: z.number() }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const scope = eventReadScope(tx, member);

    const after = input.cursor
      ? sql`(${events.startDate}, ${events.id}) < (select start_date, id from ${events} where ${and(eq(events.id, input.cursor), scope)})`
      : undefined;

    const pattern = input.search ? `%${escapeLike(input.search)}%` : undefined;

    const condition = and(
      scope,
      pattern
        ? or(
            ilike(events.titleEn, pattern),
            ilike(events.titleMn, pattern),
            ilike(events.location, pattern),
          )
        : undefined,
      compileFilter(filterFields, input.filter, { me: member.userId }),
    );

    const rows = await selectEvents(tx, and(condition, after))
      .orderBy(desc(events.startDate), desc(events.id))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit);

    return {
      items,
      nextCursor: rows.length > input.limit ? (items.at(-1)?.id ?? null) : null,
      totalCount: await tx.$count(events, condition),
    };
  });

const access = reads(readPermissions)
  .route({
    method: 'GET',
    summary:
      'Show whether the member can manage, review or see all events, and which branches they manage',
  })
  .input(z.object({}))
  .output(
    z.object({
      canManage: z.boolean(),
      canManageAll: z.boolean(),
      canReview: z.boolean(),
      canViewAll: z.boolean(),
      managedBranches: z.array(z.object({ id: z.string(), name: z.string() })),
    }),
  )
  .handler(({ context: { tx, member } }) => eventAccess(tx, member));

const get = reads(readPermissions)
  .route({ method: 'GET', summary: 'Get one event by id, with its categories and branch' })
  .input(EventId)
  .output(Event)
  .handler(({ input, context: { tx, member } }) =>
    loadEvent(tx, input.id, eventReadScope(tx, member)),
  );

const create = writes(eventWritePermissions)
  .route({
    summary:
      'Create an event as a draft by default, with start and end as ISO date-times with offset and at least one category',
  })
  .input(EventInput)
  .output(Event)
  .handler(async ({ input: { categoryIds, ...fields }, context: { tx, member } }) => {
    const status = fields.status ?? 'draft';
    const branchIds = await eventWriteBranches(tx, member);
    const branchAssociationId = branchForNewEvent(branchIds, fields.branchAssociationId ?? null);
    enforceStatus(member.can(PERMISSIONS.events.review), status);
    assertEventDetails({
      ...fields,
      branchAssociationId,
      visibility: fields.visibility ?? 'public',
    });
    await assertBranch(tx, branchAssociationId);

    const [row] = await tx
      .insert(events)
      .values({
        ...fields,
        branchAssociationId,
        orgId: member.orgId,
        createdBy: member.userId,
        status,
        ...(status === 'published' ? { reviewedBy: member.userId, reviewedAt: new Date() } : {}),
      })
      .returning({ id: events.id });

    if (!row) throw new ORPCError('INTERNAL_SERVER_ERROR');
    await assignCategories(tx, member.orgId, row.id, categoryIds);
    await recordActivity(tx, member.userId, {
      record: 'event',
      recordId: row.id,
      name: fields.titleEn,
      action: 'created',
      summary: 'Event created',
    });

    return loadEvent(tx, row.id);
  });

const RevisedEvent = EventInput.partial().extend(EventId.shape);

const update = writes(eventWritePermissions)
  .route({
    summary:
      'Change the given fields of an event; start and end are ISO date-times with offset, and editing a published or rejected event without review rights sends it back for review',
  })
  .input(RevisedEvent)
  .output(Event)
  .handler(async ({ input: { id, categoryIds, ...fields }, context: { tx, member } }) => {
    const branchIds = await eventWriteBranches(tx, member);
    const existing = await lockEvent(tx, id, eventWriteScope(branchIds));

    const branchAssociationId =
      fields.branchAssociationId === undefined
        ? existing.branchAssociationId
        : assertManagedBranch(branchIds, fields.branchAssociationId);

    assertEventDetails({
      branchAssociationId,
      startDate: fields.startDate ?? existing.startDate,
      endDate: fields.endDate ?? existing.endDate,
      visibility: fields.visibility ?? existing.visibility,
    });

    if (fields.branchAssociationId !== undefined) await assertBranch(tx, branchAssociationId);

    const status = statusAfterEdit(
      existing,
      { ...fields, categoryIds },
      member.can(PERMISSIONS.events.review),
    );

    const publication = status === 'published' && existing.status !== status;
    await tx
      .update(events)
      .set({
        ...fields,
        status,
        ...(publication ? { reviewedBy: member.userId, reviewedAt: new Date() } : {}),
        ...(status !== 'rejected' ? { rejectionReason: '' } : {}),
      })
      .where(eq(events.id, id));

    if (categoryIds && !sameCategories(existing.categoryIds, categoryIds)) {
      await assignCategories(tx, member.orgId, id, categoryIds);
    }

    const action = publication
      ? 'published'
      : status === 'pending' && existing.status !== status
        ? 'submitted'
        : 'updated';

    const summary = {
      updated: 'Event updated',
      submitted: 'Event submitted for review',
      published: 'Event published',
    }[action];

    await recordActivity(tx, member.userId, {
      record: 'event',
      recordId: id,
      name: fields.titleEn ?? existing.titleEn,
      action,
      summary,
    });

    return loadEvent(tx, id);
  });

const remove = writes(eventWritePermissions)
  .route({ summary: 'Delete an event for good; this cannot be undone' })
  .input(EventId)
  .output(EventId)
  .handler(async ({ input: { id }, context: { tx, member } }) => {
    const branchIds = await eventWriteBranches(tx, member);

    const [row] = await tx
      .delete(events)
      .where(and(eq(events.id, id), eventWriteScope(branchIds)))
      .returning({ id: events.id, titleEn: events.titleEn });

    if (!row) throw new ORPCError('NOT_FOUND', { message: 'Event not found' });
    await recordActivity(tx, member.userId, {
      record: 'event',
      recordId: id,
      name: row.titleEn,
      action: 'deleted',
      summary: 'Event deleted',
    });

    return { id };
  });

export const eventProcedures = {
  list,
  access,
  get,
  create,
  update,
  remove,
  ...eventReviewProcedures,
};
