import { ORPCError } from '@orpc/server';
import type { z } from 'zod';
import { Event, type EventInput } from './event-data.ts';

export const enforceStatus = (canReview: boolean, status: z.infer<typeof Event>['status']) => {
  if (!canReview) {
    throw new ORPCError('FORBIDDEN', {
      message: 'Only an event reviewer can change the status',
    });
  }

  if (status === 'rejected') {
    throw new ORPCError('FORBIDDEN', {
      message: 'Use the event review actions to publish or reject this event',
    });
  }
};

export const sameCategories = (left: string[], right: string[]) =>
  left.length === new Set(right).size && left.every((id) => right.includes(id));

export const statusAfterEdit = (
  current: z.infer<typeof Event>,
  fields: Partial<z.infer<typeof EventInput>>,
  canReview: boolean,
) => {
  if (fields.status !== undefined && fields.status !== current.status) {
    enforceStatus(canReview, fields.status);

    return fields.status;
  }

  if (canReview || (current.status !== 'published' && current.status !== 'rejected'))
    return current.status;
  const { isActive, status, categoryIds, branchIds, ...content } = fields;

  const changed =
    Object.entries(content).some(([field, value]) => {
      const previous = current[Event.keyof().parse(field)];

      if (previous instanceof Date && value instanceof Date)
        return previous.getTime() !== value.getTime();

      return value !== undefined && value !== previous;
    }) ||
    (categoryIds !== undefined && !sameCategories(current.categoryIds, categoryIds)) ||
    (branchIds !== undefined &&
      !sameCategories(
        current.privateBranches.map((branch) => branch.id),
        branchIds,
      ));

  return changed ? 'pending' : current.status;
};
