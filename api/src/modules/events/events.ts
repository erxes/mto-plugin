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
import { enforceStatus, sameCategories, statusAfterEdit } from './event-status.ts';
import { events } from './schema.ts';

const readPermissions = [PERMISSIONS.events.view, PERMISSIONS.events.branchManage];
const writePermissions = [PERMISSIONS.events.manage, PERMISSIONS.events.branchManage];

const list = reads(readPermissions)
  .route({ method: 'GET' })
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
  .route({ method: 'GET' })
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
  .route({ method: 'GET' })
  .input(EventId)
  .output(Event)
  .handler(({ input, context: { tx, member } }) =>
    loadEvent(tx, input.id, eventReadScope(tx, member)),
  );

const create = writes(writePermissions)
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

const update = writes(writePermissions)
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

const remove = writes(writePermissions)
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

const submit = writes(writePermissions)
  .input(EventId)
  .output(Event)
  .handler(async ({ input: { id }, context: { tx, member } }) => {
    const branchIds = await eventWriteBranches(tx, member);
    const event = await lockEvent(tx, id, eventWriteScope(branchIds));

    if (event.status !== 'draft' && event.status !== 'rejected') {
      throw new ORPCError('CONFLICT', {
        message: 'Only draft or rejected events can be submitted',
      });
    }

    await tx
      .update(events)
      .set({ status: 'pending', rejectionReason: '' })
      .where(eq(events.id, id));
    await recordActivity(tx, member.userId, {
      record: 'event',
      recordId: id,
      name: event.titleEn,
      action: 'submitted',
      summary: 'Event submitted for review',
    });

    return loadEvent(tx, id);
  });

const approve = writes(PERMISSIONS.events.review)
  .input(EventId)
  .output(Event)
  .handler(async ({ input: { id }, context: { tx, member } }) => {
    const event = await lockEvent(tx, id);

    if (event.status === 'published') {
      throw new ORPCError('CONFLICT', { message: 'This event is already published' });
    }

    await tx
      .update(events)
      .set({
        status: 'published',
        rejectionReason: '',
        reviewedBy: member.userId,
        reviewedAt: new Date(),
      })
      .where(eq(events.id, id));
    await recordActivity(tx, member.userId, {
      record: 'event',
      recordId: id,
      name: event.titleEn,
      action: 'published',
      summary: 'Event published',
    });

    return loadEvent(tx, id);
  });

const reject = writes(PERMISSIONS.events.review)
  .input(EventId.extend({ reason: z.string().trim().min(1).max(1000) }))
  .output(Event)
  .handler(async ({ input: { id, reason }, context: { tx, member } }) => {
    const event = await lockEvent(tx, id);

    if (event.status !== 'pending') {
      throw new ORPCError('CONFLICT', {
        message: 'Only events waiting for review can be rejected',
      });
    }

    await tx
      .update(events)
      .set({
        status: 'rejected',
        rejectionReason: reason,
        reviewedBy: member.userId,
        reviewedAt: new Date(),
      })
      .where(eq(events.id, id));
    await recordActivity(tx, member.userId, {
      record: 'event',
      recordId: id,
      name: event.titleEn,
      action: 'rejected',
      summary: 'Event rejected',
    });

    return loadEvent(tx, id);
  });

export const eventProcedures = {
  list,
  access,
  get,
  create,
  update,
  remove,
  submit,
  approve,
  reject,
};
