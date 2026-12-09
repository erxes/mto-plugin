import { ORPCError } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { withOrg } from '#/db/client.ts';
import { contacts, websiteRegistrations } from '#/db/schema.ts';
import { assertBranchEligibility } from '#/modules/branches/branches.ts';
import { isContact } from '#/modules/sync/copies.ts';
import { RegistrationAnswers, RegistrationBranches } from './contracts.ts';
import { assertOwnedFiles } from './files.ts';
import { isReady, ownedRegistration, type RegistrationCustomer } from './registrations.ts';
import { openRenewalFor } from './renewalWindow.ts';

export const SubmitRenewal = z.strictObject({
  answers: RegistrationAnswers,
  branchIds: RegistrationBranches.optional(),
});

export const submitRenewal = (
  { orgId, customerId, registrationId }: RegistrationCustomer,
  input: z.infer<typeof SubmitRenewal>,
) =>
  withOrg(orgId, async (tx) => {
    const row = await ownedRegistration(tx, customerId, true, registrationId);

    if (!isReady(row)) {
      throw new ORPCError('NOT_FOUND', { message: 'No registration to renew' });
    }

    const renewing = await openRenewalFor(tx, row);

    if (!renewing) {
      throw new ORPCError('CONFLICT', { message: 'No renewal form is due for this registration' });
    }

    assertOwnedFiles(input.answers, row.fileIds);

    const contactWhere = isContact(row.contactType, row.contactId);

    const [contact] = await tx
      .select({ name: contacts.name, branchId: contacts.branchId })
      .from(contacts)
      .where(contactWhere)
      .for('update');

    if (!contact) throw new ORPCError('NOT_FOUND', { message: 'No registration to renew' });

    const branchIds = input.branchIds ?? row.branchIds;

    if (input.branchIds) {
      const existingIds = contact.branchId ? [...row.branchIds, contact.branchId] : row.branchIds;
      await assertBranchEligibility(tx, branchIds, row.membershipTypeId, existingIds);
      await tx
        .update(contacts)
        .set({ branchId: branchIds[0] ?? null })
        .where(contactWhere);
    }

    const [registration] = await tx
      .update(websiteRegistrations)
      .set({
        renewalAnswers: input.answers,
        renewalFor: renewing,
        renewalSubmittedAt: new Date(),
        branchIds,
      })
      .where(eq(websiteRegistrations.id, row.id))
      .returning();

    if (!isReady(registration)) throw new ORPCError('INTERNAL_SERVER_ERROR');

    await recordActivity(tx, null, {
      record: 'registration',
      recordId: row.id,
      name: contact.name,
      action: 'updated',
      summary: 'Renewal form submitted',
    });

    return { registration };
  });
