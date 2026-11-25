import { ORPCError } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { websiteRegistrations as applications } from '#/db/schema.ts';
import { writes } from '#/orpc.ts';
import { registrationReviews as reviews } from './schema.ts';

export const registrationId = z.object({ id: z.string().trim().min(1) });
export const manage = writes(PERMISSIONS.registrations.manage);

export const loadApplication = async (tx: Tx, id: string) => {
  const [application] = await tx
    .select()
    .from(applications)
    .where(eq(applications.id, id))
    .for('update');

  if (!application || application.archivedAt) {
    throw new ORPCError('NOT_FOUND', { message: 'Registration not found' });
  }

  return application;
};

export const loadReview = async (tx: Tx, id: string) => {
  const application = await loadApplication(tx, id);

  if (application.status !== 'submitted') {
    throw new ORPCError('CONFLICT', { message: 'A draft application is not ready for review' });
  }

  await tx.insert(reviews).values({ id, orgId: application.orgId }).onConflictDoNothing();
  const [review] = await tx.select().from(reviews).where(eq(reviews.id, id));

  if (!review) throw new ORPCError('NOT_FOUND', { message: 'Registration review not found' });

  return { application, review };
};

export const saveReview = async (
  tx: Tx,
  id: string,
  userId: string,
  patch: Partial<typeof reviews.$inferInsert>,
  summary: string,
) => {
  await tx.update(reviews).set(patch).where(eq(reviews.id, id));
  await recordActivity(tx, userId, {
    record: 'registration',
    recordId: id,
    name: id,
    action: 'updated',
    summary,
  });

  return { id };
};
