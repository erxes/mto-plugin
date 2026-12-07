import { compileFilter, escapeLike, FilterParam } from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, desc, eq, ilike, inArray, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import { reads, writes } from '#/orpc.ts';
import {
  assertManagedAudience,
  assertManagedBranch,
  branchForNewEvent,
  eventAccess,
  eventReadScope,
  eventWriteBranches,
  eventWriteScope,
  readPermissions,
  writePermissions,
} from './event-access.ts';
import {
  Event,
  EventId,
  EventInput,
  assertBranch,
  assertEventDetails,
  assignBranches,
  assignCategories,
  filterFields,
  loadEvent,
  lockEvent,
  selectEvents,
} from './event-data.ts';
import { approve, reject, submit } from './event-review.ts';
import { branchSummary } from './event-summary.ts';
import { enforceStatus, sameCategories, statusAfterEdit } from './event-status.ts';
import { events } from './schema.ts';

const list = reads(readPermissions)
  .route({ method: 'GET' })
  .input(
    z.object({
      search: z.string().trim().max(200).optional(),
      filter: FilterParam.optional(),
      visibility: EventInput.shape.visibility,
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
      input.visibility
        ? eq(events.visibility, input.visibility)
        : ne(events.visibility, 'branch_members'),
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
      audienceBranches: z.array(z.object({ id: z.string(), name: z.string() })),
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
  .handler(async ({ input, context: { tx, member } }) => {
    const { categoryIds, branchIds: audienceBranchIds = [], ...fields } = input;
    const canReview = member.can(PERMISSIONS.events.review);
    const initialStatus = canReview ? 'draft' : 'pending';
    const status = fields.status ?? initialStatus;
    const visibility = fields.visibility ?? 'public';
    const branchIds = await eventWriteBranches(tx, member);
    const branchAssociationId = branchForNewEvent(branchIds, fields.branchAssociationId ?? null);

    if (status !== initialStatus) enforceStatus(canReview, status);
    assertManagedAudience(branchIds, visibility, audienceBranchIds);
    assertEventDetails({
      ...fields,
      branchAssociationId,
      visibility,
      branchIds: audienceBranchIds,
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

    if (visibility === 'branch_members')
      await assignBranches(tx, member.orgId, row.id, audienceBranchIds);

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
  .handler(async ({ input, context: { tx, member } }) => {
    const { id, categoryIds, branchIds: requested, ...fields } = input;
    const branchIds = await eventWriteBranches(tx, member);
    const existing = await lockEvent(tx, id, eventWriteScope(branchIds));

    const branchAssociationId =
      fields.branchAssociationId === undefined
        ? existing.branchAssociationId
        : assertManagedBranch(branchIds, fields.branchAssociationId);

    const visibility = fields.visibility ?? existing.visibility;
    const currentBranchIds = existing.privateBranches.map((branch) => branch.id);

    const audienceBranchIds =
      visibility === 'branch_members' ? (requested ?? currentBranchIds) : [];

    assertManagedAudience(branchIds, visibility, audienceBranchIds);
    assertEventDetails({
      branchAssociationId,
      startDate: fields.startDate ?? existing.startDate,
      endDate: fields.endDate ?? existing.endDate,
      visibility,
      branchIds: audienceBranchIds,
    });

    if (fields.branchAssociationId !== undefined) await assertBranch(tx, branchAssociationId);

    const status = statusAfterEdit(
      existing,
      { ...fields, categoryIds, branchIds: audienceBranchIds },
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

    if (!sameCategories(currentBranchIds, audienceBranchIds)) {
      await assignBranches(tx, member.orgId, id, audienceBranchIds);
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
  .input(z.union([EventId, z.object({ ids: z.array(z.string()).min(1).max(500) })]))
  .output(z.object({ ids: z.array(z.string()) }))
  .handler(async ({ input, context: { tx, member } }) => {
    const ids = 'id' in input ? [input.id] : [...new Set(input.ids)];
    const branchIds = await eventWriteBranches(tx, member);

    const removed = await tx
      .delete(events)
      .where(and(inArray(events.id, ids), eventWriteScope(branchIds)))
      .returning({ id: events.id, titleEn: events.titleEn });

    if (removed.length !== ids.length)
      throw new ORPCError('NOT_FOUND', { message: 'Event not found' });

    await Promise.all(
      removed.map((row) =>
        recordActivity(tx, member.userId, {
          record: 'event',
          recordId: row.id,
          name: row.titleEn,
          action: 'deleted',
          summary: 'Event deleted',
        }),
      ),
    );

    return { ids };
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
  branchSummary,
};
