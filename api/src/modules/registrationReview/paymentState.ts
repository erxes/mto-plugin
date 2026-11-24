import { randomUUID } from 'node:crypto';
import { currencyDigits, type Invoice } from '@erxes/core-contract';
import { ORPCError } from '@orpc/server';
import { and, eq, isNull } from 'drizzle-orm';
import { recordActivity } from '#/activity.ts';
import { PLUGIN } from '#/config.ts';
import type { Tx } from '#/db/client.ts';
import { websiteRegistrations as applications } from '#/db/schema.ts';
import { registrationFeeFor } from '#/modules/settings/fees.ts';
import {
  renewalIsDue,
  validThroughJoiningYear,
  validThroughRenewalYear,
} from './membershipTerm.ts';
import { registrationReviews as reviews } from './schema.ts';

export const registrationCurrency = 'MNT';
export const registrationInvoiceReference = 'mto.registration';

type Review = typeof reviews.$inferSelect;

type ReviewPatch = Partial<typeof reviews.$inferInsert>;

export type PaymentKind = 'joining' | 'renewal';

export interface PaymentAttempt {
  id: string;
  kind: PaymentKind;
  amount: number;
  key: string;
  invoiceId: string | null;
  lease: string | null;
}

const feeInMinorUnits = (fee: number) => fee * 10 ** currencyDigits(registrationCurrency);

const keyForPeriod = (kind: PaymentKind, expiry: Date | null) =>
  `${registrationInvoiceReference}:${kind}:${kind === 'joining' ? 'initial' : expiry?.getTime()}:`;

const findAttempt = (review: Review, kind: PaymentKind): PaymentAttempt | null => {
  const key = kind === 'joining' ? review.joiningInvoiceKey : review.renewalInvoiceKey;
  const invoiceId = kind === 'joining' ? review.joiningInvoiceId : review.renewalInvoiceId;
  const fee = kind === 'joining' ? review.joiningFee : review.renewalFee;

  return key && fee
    ? { id: review.id, kind, amount: feeInMinorUnits(fee), key, invoiceId, lease: null }
    : null;
};

const readReview = async (tx: Tx, id: string) => {
  const [review] = await tx.select().from(reviews).where(eq(reviews.id, id));

  return review;
};

const lockRegistration = async (tx: Tx, id: string) => {
  const [application] = await tx
    .select()
    .from(applications)
    .where(eq(applications.id, id))
    .for('update');

  return application;
};

export const readAttempt = async (tx: Tx, id: string, kind: PaymentKind) => {
  const review = await readReview(tx, id);

  return review ? findAttempt(review, kind) : null;
};

const saveClaim = async (tx: Tx, claim: PaymentAttempt, fee: number) => {
  const columns =
    claim.kind === 'joining'
      ? { joiningInvoiceKey: claim.key, joiningInvoiceId: null }
      : { renewalInvoiceKey: claim.key, renewalInvoiceId: null, renewalFee: fee };

  await tx
    .update(reviews)
    .set({ ...columns, invoiceLease: claim.lease })
    .where(eq(reviews.id, claim.id));

  return claim;
};

const needsRenewal = (review: Review, now: Date) =>
  Boolean(
    review.ceoApprovedAt &&
    review.paymentStatus !== 'unpaid' &&
    review.membershipValidUntil &&
    renewalIsDue(review.membershipValidUntil, now),
  );

const assertPayable = (
  application: typeof applications.$inferSelect,
  review: Review,
  kind: PaymentKind,
  now: Date,
) => {
  if (application.status !== 'submitted' || review.rejectedAt || review.holdStatus) {
    throw new ORPCError('CONFLICT', {
      message: 'This registration cannot be invoiced in its current state',
    });
  }

  if (
    kind === 'joining' ? !(review.adminApprovedAt && review.joiningFee) : !needsRenewal(review, now)
  ) {
    throw new ORPCError('CONFLICT', {
      message: 'This registration does not have an invoiceable fee',
    });
  }
};

const wasSettled = (review: Review, kind: PaymentKind, attempt: PaymentAttempt | null) =>
  kind === 'joining'
    ? review.paymentStatus !== 'unpaid'
    : Boolean(attempt?.invoiceId && review.renewalReference === attempt.invoiceId);

export const prepareInvoice = async (
  tx: Tx,
  id: string,
  kind: PaymentKind,
  replacing?: PaymentAttempt,
) => {
  const application = await lockRegistration(tx, id);
  const review = application && (await readReview(tx, id));

  if (!application || application.archivedAt || !review) {
    throw new ORPCError('NOT_FOUND', { message: 'Registration review not found' });
  }

  const now = new Date();
  const attempt = findAttempt(review, kind);
  const settled = wasSettled(review, kind, attempt);

  if (settled && (kind === 'joining' || !needsRenewal(review, now))) {
    if (!replacing && attempt?.invoiceId) return attempt;

    throw new ORPCError('CONFLICT', { message: 'This registration fee is already settled' });
  }

  assertPayable(application, review, kind, now);

  const period = keyForPeriod(kind, review.membershipValidUntil);
  const current = attempt?.key.startsWith(period) ? attempt : null;

  if (
    replacing &&
    (!current ||
      current.key !== replacing.key ||
      current.invoiceId !== replacing.invoiceId ||
      settled)
  ) {
    throw new ORPCError('CONFLICT', {
      message: 'This invoice changed. Check the registration and try again.',
    });
  }

  if (current?.invoiceId && !replacing) return current;

  if (Number(review.invoiceLease?.split(':', 1)[0]) > now.getTime()) {
    throw new ORPCError('CONFLICT', {
      message: 'An invoice request is still processing. Try again shortly.',
    });
  }

  const fee =
    kind === 'joining'
      ? review.joiningFee
      : current
        ? review.renewalFee
        : (await registrationFeeFor(tx, application)).amount;

  if (
    fee === null ||
    fee <= 0 ||
    !Number.isSafeInteger(feeInMinorUnits(fee)) ||
    feeInMinorUnits(fee) > 100_000_000_000
  ) {
    throw new ORPCError('BAD_REQUEST', {
      message: 'The registration fee is outside the invoice amount supported by Core',
    });
  }

  const lease = `${now.getTime() + 120_000}:${randomUUID()}`;
  const key = current && !replacing ? current.key : `${period}${randomUUID()}`;

  return saveClaim(
    tx,
    { id, kind, amount: feeInMinorUnits(fee), key, invoiceId: null, lease },
    fee,
  );
};

export const releaseRefusedInvoice = async (tx: Tx, attempt: PaymentAttempt) => {
  if (!attempt.lease) return;

  const key = attempt.kind === 'joining' ? reviews.joiningInvoiceKey : reviews.renewalInvoiceKey;
  const invoice = attempt.kind === 'joining' ? reviews.joiningInvoiceId : reviews.renewalInvoiceId;

  const clear =
    attempt.kind === 'joining' ? { joiningInvoiceKey: null } : { renewalInvoiceKey: null };

  await tx
    .update(reviews)
    .set({ ...clear, invoiceLease: null })
    .where(
      and(
        eq(reviews.id, attempt.id),
        eq(reviews.invoiceLease, attempt.lease),
        eq(key, attempt.key),
        isNull(invoice),
      ),
    );
};

export const matchesInvoice = (invoice: Invoice, attempt: PaymentAttempt) =>
  invoice.source === PLUGIN &&
  invoice.method === 'gateway' &&
  invoice.referenceType === registrationInvoiceReference &&
  invoice.referenceId === attempt.id &&
  invoice.currency === registrationCurrency &&
  invoice.amount === attempt.amount &&
  invoice.metadata.mtoInvoiceKey === attempt.key &&
  invoice.metadata.mtoInvoiceKind === attempt.kind &&
  (!attempt.invoiceId || invoice.id === attempt.invoiceId);

const paymentPatch = (review: Review, attempt: PaymentAttempt, invoice: Invoice): ReviewPatch => {
  const { status, paidAmount, refundedAmount } = invoice;

  if (status !== 'paid' || paidAmount !== attempt.amount || refundedAmount || !invoice.paidAt)
    return {};

  const paidAt = new Date(invoice.paidAt);
  const expires = review.membershipValidUntil;

  if (attempt.kind === 'joining' && review.paymentStatus === 'unpaid') {
    return {
      paymentStatus: 'paid',
      paymentReference: invoice.id,
      paidAt,
      membershipValidUntil: expires && expires < paidAt ? validThroughJoiningYear(paidAt) : expires,
    };
  }

  if (
    attempt.kind === 'renewal' &&
    expires &&
    review.renewalReference !== invoice.id &&
    attempt.key.startsWith(keyForPeriod('renewal', expires))
  ) {
    return {
      renewalReference: invoice.id,
      renewedAt: paidAt,
      membershipValidUntil: validThroughRenewalYear(expires, paidAt),
      ...(review.manualStatus === 'expired' && { manualStatus: null }),
    };
  }

  return {};
};

export const reconcileInvoice = async (
  tx: Tx,
  attempt: PaymentAttempt,
  invoice: Invoice,
  userId: string | null,
) => {
  const application = await lockRegistration(tx, attempt.id);

  if (!application) return false;

  const review = await readReview(tx, attempt.id);
  const current = review && findAttempt(review, attempt.kind);

  if (!review || !current || current.key !== attempt.key || !matchesInvoice(invoice, current))
    return false;

  const attached = current.invoiceId === null;

  const attachment =
    attempt.kind === 'joining'
      ? { joiningInvoiceId: invoice.id }
      : { renewalInvoiceId: invoice.id };

  const payment = paymentPatch(review, attempt, invoice);
  const settled = Boolean(payment.paidAt ?? payment.renewedAt);

  if (attached || settled) {
    await tx
      .update(reviews)
      .set({ ...attachment, ...payment, invoiceLease: null })
      .where(eq(reviews.id, attempt.id));
    await recordActivity(tx, userId, {
      record: 'registration',
      recordId: attempt.id,
      name: attempt.id,
      action: 'updated',
      summary: settled
        ? attempt.kind === 'joining'
          ? 'Joining invoice paid'
          : 'Membership renewal paid'
        : attempt.kind === 'joining'
          ? 'Joining invoice issued'
          : 'Membership renewal invoice issued',
    });
  }

  return !(application.archivedAt ?? review.rejectedAt ?? review.holdStatus);
};
