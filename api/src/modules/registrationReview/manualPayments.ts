import { ORPCError } from '@orpc/server';
import { z } from 'zod';
import { registrationFeeFor } from '#/modules/settings/fees.ts';
import {
  renewalIsDue,
  validThroughJoiningYear,
  validThroughRenewalYear,
} from './membershipTerm.ts';
import { loadReview, manage, registrationId, saveReview } from './reviewRecord.ts';

const confirmation = registrationId.extend({ reference: z.string().trim().min(1).max(500) });

const verifyManualPayment = manage
  .route({
    summary:
      'Mark the joining fee of an approved registration as paid outside the gateway, with a payment reference',
  })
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
  .route({
    summary:
      'Record a renewal paid outside the gateway, with a payment reference, and extend the membership by a year',
  })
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

export const registrationReviewManualPayments = { verifyManualPayment, verifyManualRenewal };
