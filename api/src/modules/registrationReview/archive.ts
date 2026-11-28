import { ORPCError } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import { foreignKeyViolation, type Tx, uniqueViolation } from '#/db/client.ts';
import { websiteRegistrations as applications } from '#/db/schema.ts';
import { writes } from '#/orpc.ts';

const registrationId = z.object({ id: z.string().trim().min(1) });
const manage = writes(PERMISSIONS.registrations.manage);

const restoreErrors = {
  APPLICANT_HAS_REGISTRATION: {
    status: 409,
    message: 'This applicant already has another registration that is not archived',
  },
  APPLICANT_REMOVED: {
    status: 409,
    message: 'The applicant of this registration is no longer in MTO',
  },
};

const lockApplication = async (tx: Tx, id: string) => {
  const [application] = await tx
    .select()
    .from(applications)
    .where(eq(applications.id, id))
    .for('update');

  return application;
};

const archive = manage
  .input(registrationId)
  .output(registrationId)
  .handler(async ({ input: { id }, context: { tx, member } }) => {
    const application = await lockApplication(tx, id);

    if (!application || application.archivedAt) {
      throw new ORPCError('NOT_FOUND', { message: 'Registration not found' });
    }

    await tx
      .update(applications)
      .set({
        archivedAt: new Date(),
        archivedContactId: application.contactId,
        contactId: null,
      })
      .where(eq(applications.id, id));

    await recordActivity(tx, member.userId, {
      record: 'registration',
      recordId: id,
      name: id,
      action: 'updated',
      summary: 'Registration archived',
    });

    return { id };
  });

const restore = manage
  .errors(restoreErrors)
  .input(registrationId)
  .output(registrationId)
  .handler(async ({ input: { id }, context: { tx, member }, errors }) => {
    const application = await lockApplication(tx, id);

    if (!application?.archivedAt) {
      throw new ORPCError('NOT_FOUND', { message: 'Archived registration not found' });
    }

    await tx
      .update(applications)
      .set({
        archivedAt: null,
        archivedContactId: null,
        contactId: application.archivedContactId,
      })
      .where(eq(applications.id, id))
      .catch((error: unknown) => {
        if (uniqueViolation(error)) throw errors.APPLICANT_HAS_REGISTRATION();

        if (foreignKeyViolation(error)) throw errors.APPLICANT_REMOVED();

        throw error;
      });

    await recordActivity(tx, member.userId, {
      record: 'registration',
      recordId: id,
      name: id,
      action: 'updated',
      summary: 'Registration restored',
    });

    return { id };
  });

export const registrationReviewArchive = { archive, restore };
