import { eq } from 'drizzle-orm';
import type { Tx } from '#/db/client.ts';
import { registrationReviews } from '#/db/schema.ts';
import { renewalIsDue } from '#/modules/registrationReview/membershipTerm.ts';
import type { ownedRegistration } from './registrations.ts';

export const RENEWAL_FORM_TYPES: readonly string[] = ['tour_operator', 'tourist_camp'];

type Application = NonNullable<Awaited<ReturnType<typeof ownedRegistration>>>;

export const openRenewalFor = async (tx: Tx, application: Application, now = new Date()) => {
  if (application.status !== 'submitted') return null;

  if (!RENEWAL_FORM_TYPES.includes(application.membershipTypeId)) return null;

  const [review] = await tx
    .select({
      validUntil: registrationReviews.membershipValidUntil,
      holdStatus: registrationReviews.holdStatus,
      rejectedAt: registrationReviews.rejectedAt,
      ceoApprovedAt: registrationReviews.ceoApprovedAt,
      paymentStatus: registrationReviews.paymentStatus,
    })
    .from(registrationReviews)
    .where(eq(registrationReviews.id, application.id));

  if (
    !review?.validUntil ||
    review.holdStatus ||
    review.rejectedAt ||
    !review.ceoApprovedAt ||
    review.paymentStatus === 'unpaid' ||
    !renewalIsDue(review.validUntil, now)
  )
    return null;

  return application.renewalFor?.getTime() === review.validUntil.getTime()
    ? null
    : review.validUntil;
};
