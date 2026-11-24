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
import { reads, writes } from '#/orpc.ts';
import { queueRegistrationInvoice } from './invoiceJobs.ts';
import { RegistrationStaffStatus } from './listFields.ts';
import {
  joiningAmount,
  renewalIsDue,
  validThroughJoiningYear,
  validThroughRenewalYear,
} from './membershipTerm.ts';
import { registrationReviews as reviews } from './schema.ts';
import { resetDecisions, staffStatusPatch } from './staffStatus.ts';

const registrationId = z.object({ id: z.string().trim().min(1) });
const confirmation = registrationId.extend({ reference: z.string().trim().min(1).max(500) });
const manage = writes(PERMISSIONS.registrations.manage);

const findSettings = async (tx: Tx) => (await tx.select().from(mtoSettings).limit(1))[0];

const loadApplication = async (tx: Tx, id: string) => {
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

const loadReview = async (tx: Tx, id: string) => {
  const application = await loadApplication(tx, id);

  if (application.status !== 'submitted') {
    throw new ORPCError('CONFLICT', { message: 'A draft application is not ready for review' });
  }

  await tx.insert(reviews).values({ id, orgId: application.orgId }).onConflictDoNothing();
  const [review] = await tx.select().from(reviews).where(eq(reviews.id, id));

  if (!review) throw new ORPCError('NOT_FOUND', { message: 'Registration review not found' });

  return { application, review };
};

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

const saveReview = async (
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

const access = reads(PERMISSIONS.registrations.view)
  .route({ method: 'GET' })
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
  .input(registrationId)
  .output(registrationId)
  .handler(async ({ input: { id }, context: { tx, member } }) => {
    const { review } = await loadReview(tx, id);

    if (!review.rejectedAt)
      throw new ORPCError('CONFLICT', { message: 'Registration is not rejected' });

    return saveReview(tx, id, member.userId, resetDecisions, 'Registration reopened');
  });

const setHold = manage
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
  .input(registrationId.extend({ status: RegistrationStaffStatus }))
  .output(registrationId)
  .handler(async ({ input: { id, status }, context: { tx, member } }) => {
    const { review } = await loadReview(tx, id);
    const patch = staffStatusPatch(review, status);

    if (!patch) return { id };

    return saveReview(tx, id, member.userId, patch, 'Registration status changed');
  });

const archive = manage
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

const verifyManualPayment = manage
  .input(confirmation)
  .output(registrationId)
  .handler(async ({ input: { id, reference }, context: { tx, member } }) => {
    const { review } = await loadReview(tx, id);

    if (review.paymentStatus === 'manual_verified' && reference === review.paymentReference)
      return { id };

    if (
      !review.adminApprovedAt ||
      !review.joiningFee ||
      review.joiningInvoiceKey ||
      review.paymentStatus !== 'unpaid' ||
      review.rejectedAt ||
      review.holdStatus
    ) {
      throw new ORPCError('CONFLICT', { message: 'No outstanding joining fee to verify' });
    }

    const now = new Date();

    const membershipValidUntil =
      review.membershipValidUntil && review.membershipValidUntil < now
        ? validThroughJoiningYear(now)
        : review.membershipValidUntil;

    return saveReview(
      tx,
      id,
      member.userId,
      {
        paymentStatus: 'manual_verified',
        paymentReference: reference,
        paidAt: now,
        membershipValidUntil,
      },
      'Joining payment verified',
    );
  });

const verifyManualRenewal = manage
  .input(confirmation)
  .output(registrationId)
  .handler(async ({ input: { id, reference }, context: { tx, member } }) => {
    const { application, review } = await loadReview(tx, id);

    if (review.renewalReference === reference) return { id };

    const now = new Date();

    if (
      !review.ceoApprovedAt ||
      !review.membershipValidUntil ||
      review.holdStatus ||
      (review.renewalInvoiceKey &&
        (!review.renewalInvoiceId || review.renewalReference !== review.renewalInvoiceId)) ||
      review.paymentStatus === 'unpaid' ||
      !renewalIsDue(review.membershipValidUntil, now)
    ) {
      throw new ORPCError('CONFLICT', { message: 'This registration does not have a renewal due' });
    }

    const fee = await registrationFeeFor(tx, application);

    if (fee.oneTime) throw new ORPCError('CONFLICT', { message: 'One-time fees do not renew' });

    return saveReview(
      tx,
      id,
      member.userId,
      {
        renewalFee: fee.amount,
        renewalReference: reference,
        renewedAt: now,
        membershipValidUntil: validThroughRenewalYear(review.membershipValidUntil, now),
        ...(review.manualStatus === 'expired' && { manualStatus: null }),
      },
      'Membership renewal verified',
    );
  });

export const registrationReviewDecisions = {
  access,
  approve,
  reject,
  reopen,
  setHold,
  setStatus,
  archive,
  verifyManualPayment,
  verifyManualRenewal,
};
