import { ORPCError } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { websiteRegistrations as applications } from '#/db/schema.ts';
import {
  listRegistrationFees,
  RegistrationFeeChange,
  registrationFeeFor,
} from '#/modules/settings/fees.ts';
import { mtoSettings } from '#/modules/settings/schema.ts';
import { reads } from '#/orpc.ts';
import { queueRegistrationInvoice } from './invoiceJobs.ts';
import { RegistrationStaffStatus } from './listFields.ts';
import { joiningAmount, validThroughJoiningYear } from './membershipTerm.ts';
import { loadApplication, loadReview, manage, registrationId, saveReview } from './reviewRecord.ts';
import type { registrationReviews as reviews } from './schema.ts';
import { resetDecisions, staffStatusPatch } from './staffStatus.ts';

const findSettings = async (tx: Tx) => (await tx.select().from(mtoSettings).limit(1))[0];

const assertDecision = async (tx: Tx, review: typeof reviews.$inferSelect, userId: string) => {
  if (review.rejectedAt || review.ceoApprovedAt || review.holdStatus || review.manualStatus) {
    throw new ORPCError('CONFLICT', { message: 'This registration is not awaiting a decision' });
  }

  if (!review.adminApprovedAt) return 'admin';
  const settings = await findSettings(tx);

  if (!settings?.ceoUserIds.includes(userId)) {
    throw new ORPCError('FORBIDDEN', { message: 'Final approval requires an executive director' });
  }

  return 'ceo';
};

const access = reads(PERMISSIONS.registrations.view)
  .route({
    method: 'GET',
    summary:
      'Show whether I can manage registrations or give final approval, and the registration fees in whole MNT',
  })
  .input(z.object({}))
  .output(
    z.object({
      canManage: z.boolean(),
      isCeo: z.boolean(),
      registrationFees: z.array(RegistrationFeeChange),
    }),
  )
  .handler(async ({ context: { tx, member } }) => {
    const settings = await findSettings(tx);

    return {
      canManage: member.canChange() && member.can(PERMISSIONS.registrations.manage),
      isCeo: settings?.ceoUserIds.includes(member.userId) ?? false,
      registrationFees: listRegistrationFees(settings?.registrationFees ?? {}).map(
        ({ feeKey, amount }) => ({ feeKey, amount }),
      ),
    };
  });

const approve = manage
  .route({
    summary:
      'Approve a registration: the first approval sets the joining fee and queues its invoice, the final one by an executive director starts the membership',
  })
  .input(registrationId)
  .output(registrationId)
  .handler(async ({ input: { id }, context: { tx, member } }) => {
    const { application, review } = await loadReview(tx, id);
    const stage = await assertDecision(tx, review, member.userId);
    const fee = await registrationFeeFor(tx, application);
    const now = new Date();

    if (stage === 'admin') {
      const result = await saveReview(
        tx,
        id,
        member.userId,
        {
          adminApprovedAt: now,
          adminApprovedBy: member.userId,
          joiningFee:
            (review.paidAt ?? review.joiningInvoiceKey)
              ? review.joiningFee
              : joiningAmount(fee.amount, fee.proratedByQuarter, now),
        },
        'Registration approved by admin',
      );

      if (
        application.customerId &&
        application.contactId &&
        review.paymentStatus === 'unpaid' &&
        !review.joiningInvoiceId
      ) {
        await queueRegistrationInvoice(tx, member.orgId, {
          id,
          kind: 'joining',
          period: now.toISOString(),
        });
      }

      return result;
    }

    return saveReview(
      tx,
      id,
      member.userId,
      {
        ceoApprovedAt: now,
        ceoApprovedBy: member.userId,
        membershipValidUntil: fee.oneTime ? null : validThroughJoiningYear(now),
      },
      'Registration approved by executive director',
    );
  });

const reject = manage
  .route({ summary: 'Reject a registration that awaits a decision, with a reason' })
  .input(registrationId.extend({ reason: z.string().trim().min(1).max(2000) }))
  .output(registrationId)
  .handler(async ({ input: { id, reason }, context: { tx, member } }) => {
    const { review } = await loadReview(tx, id);
    await assertDecision(tx, review, member.userId);

    return saveReview(
      tx,
      id,
      member.userId,
      {
        rejectedAt: new Date(),
        rejectedBy: member.userId,
        rejectionReason: reason,
      },
      'Registration rejected',
    );
  });

const reopen = manage
  .route({
    summary: 'Reopen a rejected registration and clear all its approvals, holds and status',
  })
  .input(registrationId)
  .output(registrationId)
  .handler(async ({ input: { id }, context: { tx, member } }) => {
    const { review } = await loadReview(tx, id);

    if (!review.rejectedAt)
      throw new ORPCError('CONFLICT', { message: 'Registration is not rejected' });

    return saveReview(tx, id, member.userId, resetDecisions, 'Registration reopened');
  });

const setHold = manage
  .route({
    summary:
      'Put a registration on hold as materials ended or suspended, or lift the hold with null',
  })
  .input(registrationId.extend({ holdStatus: z.enum(['materials_ended', 'suspended']).nullable() }))
  .output(registrationId)
  .handler(async ({ input: { id, holdStatus }, context: { tx, member } }) => {
    const { review } = await loadReview(tx, id);

    if (holdStatus === review.holdStatus) return { id };

    return saveReview(
      tx,
      id,
      member.userId,
      { holdStatus },
      holdStatus ? 'Registration placed on hold' : 'Registration hold lifted',
    );
  });

const setStatus = manage
  .route({
    summary:
      'Set the staff status of a registration; pending clears all approvals, and any other status clears a rejection',
  })
  .input(registrationId.extend({ status: RegistrationStaffStatus }))
  .output(registrationId)
  .handler(async ({ input: { id, status }, context: { tx, member } }) => {
    const { review } = await loadReview(tx, id);
    const patch = staffStatusPatch(review, status);

    if (!patch) return { id };

    return saveReview(tx, id, member.userId, patch, 'Registration status changed');
  });

const archive = manage
  .route({
    summary:
      'Archive a registration and unlink it from its contact, so the contact can apply again',
  })
  .input(registrationId)
  .output(registrationId)
  .handler(async ({ input: { id }, context: { tx, member } }) => {
    const application = await loadApplication(tx, id);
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

export const registrationReviewDecisions = {
  access,
  approve,
  reject,
  reopen,
  setHold,
  setStatus,
  archive,
};
