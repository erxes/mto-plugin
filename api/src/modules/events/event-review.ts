import { ORPCError } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import { writes } from '#/orpc.ts';
import { eventWritePermissions, eventWriteBranches, eventWriteScope } from './event-access.ts';
import { Event, EventId, loadEvent, lockEvent } from './event-data.ts';
import { events } from './schema.ts';

const submit = writes(eventWritePermissions)
  .route({ summary: 'Send a draft or rejected event for review, which marks it pending' })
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
  .route({ summary: 'Approve an event and publish it, clearing any rejection reason' })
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
  .route({ summary: 'Reject an event waiting for review, with a reason kept on the event' })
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

export const eventReviewProcedures = { submit, approve, reject };
