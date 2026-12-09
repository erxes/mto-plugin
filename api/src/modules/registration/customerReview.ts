import type { Invoice } from '@erxes/core-contract';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { core } from '#/core.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import { registrationReviews } from '#/db/schema.ts';
import { logger } from '#/logger.ts';
import { isInlinePng } from '#/modules/partners/schema.ts';
import { renewalIsDue } from '#/modules/registrationReview/membershipTerm.ts';
import {
  matchesInvoice,
  type PaymentAttempt,
  readAttempt,
  registrationInvoiceReference,
} from '#/modules/registrationReview/paymentState.ts';
import { webUrl } from '#/modules/website/media.ts';
import { isReady, ownedRegistration, type RegistrationCustomer } from './registrations.ts';
import { openRenewalFor, RENEWAL_FORM_TYPES } from './renewalWindow.ts';

const Status = z.enum([
  'admin_pending',
  'ceo_pending',
  'payment_pending',
  'active',
  'expired',
  'materials_ended',
  'suspended',
  'rejected',
]);

const Payment = z.object({
  kind: z.enum(['joining', 'renewal']),
  expiresAt: z.iso.datetime(),
  paymentUrl: z.url({ protocol: /^https?$/ }).nullable(),
  qrImage: z.string().nullable(),
});

export const CustomerReview = z.object({
  status: Status,
  paymentStatus: z.enum(['unpaid', 'manual_verified', 'paid']),
  joiningFee: z.number().nullable(),
  renewalFee: z.number().nullable(),
  membershipValidUntil: z.iso.datetime().nullable(),
  rejectionReason: z.string().nullable(),
  renewalForm: z.enum(['due', 'sent']).nullable(),
  payment: Payment.nullable(),
});

type Review = typeof registrationReviews.$inferSelect;

type Application = NonNullable<Awaited<ReturnType<typeof ownedRegistration>>>;

const statusOf = (review: Review | undefined, now: Date): z.infer<typeof Status> => {
  if (review?.holdStatus) return review.holdStatus;

  if (review?.rejectedAt) return 'rejected';

  if (review?.manualStatus === 'expired') return 'expired';

  if (!review?.adminApprovedAt) return 'admin_pending';

  if (!review.ceoApprovedAt) return 'ceo_pending';

  if (review.paymentStatus === 'unpaid') return 'payment_pending';

  if (review.membershipValidUntil && review.membershipValidUntil < now) return 'expired';

  return 'active';
};

const availableAttempt = async (tx: Tx, application: Application, review: Review, now: Date) => {
  if (review.holdStatus || review.rejectedAt || !review.ceoApprovedAt) return null;

  if (review.paymentStatus === 'unpaid') {
    return readAttempt(tx, application.id, 'joining');
  }

  const expires = review.membershipValidUntil;

  if (!expires || !renewalIsDue(expires, now)) return null;

  const attempt = await readAttempt(tx, application.id, 'renewal');
  const period = `${registrationInvoiceReference}:renewal:${expires.getTime()}:`;

  return attempt?.invoiceId &&
    attempt.key.startsWith(period) &&
    attempt.invoiceId !== review.renewalReference
    ? attempt
    : null;
};

const readOwnedReview = ({ orgId, customerId, registrationId }: RegistrationCustomer) =>
  withOrg(orgId, async (tx) => {
    const application = await ownedRegistration(tx, customerId, false, registrationId);

    if (!isReady(application) || application.status !== 'submitted') return null;

    const [current] = await tx
      .select()
      .from(registrationReviews)
      .where(eq(registrationReviews.id, application.id));

    const now = new Date();

    const renewalSent =
      RENEWAL_FORM_TYPES.includes(application.membershipTypeId) &&
      Boolean(current?.membershipValidUntil) &&
      application.renewalFor?.getTime() === current?.membershipValidUntil?.getTime();

    const renewalForm: z.infer<typeof CustomerReview>['renewalForm'] = (await openRenewalFor(
      tx,
      application,
      now,
    ))
      ? 'due'
      : renewalSent
        ? 'sent'
        : null;

    return {
      review: {
        status: statusOf(current, now),
        paymentStatus: current?.paymentStatus ?? 'unpaid',
        joiningFee: current?.joiningFee ?? null,
        renewalFee: current?.renewalFee ?? null,
        membershipValidUntil: current?.membershipValidUntil?.toISOString() ?? null,
        rejectionReason: current?.rejectedAt ? current.rejectionReason : null,
        renewalForm,
        payment: null,
      },
      attempt: current ? await availableAttempt(tx, application, current, now) : null,
    };
  });

const paymentOf = (invoice: Invoice, attempt: PaymentAttempt): z.infer<typeof Payment> | null => {
  if (
    !matchesInvoice(invoice, attempt) ||
    invoice.status !== 'pending' ||
    new Date(invoice.expiresAt).getTime() <= Date.now()
  )
    return null;

  const paymentUrl =
    [invoice.payment.shortUrl, ...invoice.payment.links.map(({ link }) => link)]
      .map((url) => (url ? webUrl(url)?.href : undefined))
      .find(Boolean) ?? null;

  const qr = invoice.payment.qrImage;
  const qrImage = qr && isInlinePng(qr) ? qr : null;

  return paymentUrl || qrImage
    ? {
        kind: attempt.kind,
        expiresAt: new Date(invoice.expiresAt).toISOString(),
        paymentUrl,
        qrImage,
      }
    : null;
};

export async function getCustomerReview(customer: RegistrationCustomer) {
  const current = await readOwnedReview(customer);

  if (!current?.attempt?.invoiceId) return { review: current?.review ?? null };

  const invoiceId = current.attempt.invoiceId;

  const invoice = await core
    .forOrg(customer.orgId)
    .payments.getInvoice({ id: invoiceId }, { signal: AbortSignal.timeout(5_000) })
    .catch(() => {
      logger.warn(
        { orgId: customer.orgId, registrationId: current.attempt?.id },
        'Applicant invoice details are temporarily unavailable',
      );

      return null;
    });

  const latest = await readOwnedReview(customer);

  if (!latest) return { review: null };

  const attempt = latest.attempt;

  const payment =
    invoice && attempt?.invoiceId === invoiceId && attempt.key === current.attempt.key
      ? paymentOf(invoice, attempt)
      : null;

  return { review: { ...latest.review, payment } };
}
