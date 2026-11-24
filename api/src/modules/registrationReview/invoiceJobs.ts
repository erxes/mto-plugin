import type { PluginJobDelivery } from '@erxes/core-contract';
import { enqueueJob } from '@erxes/plugin-sdk';
import { and, asc, eq, gt, isNotNull, isNull, lte, ne, or } from 'drizzle-orm';
import { z } from 'zod';
import { type Tx, withOrg } from '#/db/client.ts';
import {
  mtoCustomerAccounts as accounts,
  websiteRegistrations as applications,
} from '#/db/schema.ts';
import { renewalIsDue, validThroughJoiningYear } from './membershipTerm.ts';
import { prepareInvoice } from './paymentState.ts';
import { openQueuedInvoice } from './payments.ts';
import { registrationReviews as reviews } from './schema.ts';

export const registrationInvoiceJobName = 'registrations.invoice.open';
export const registrationRenewalJobName = 'registrations.renewals';

const InvoiceJob = z.object({
  id: z.string().min(1).max(100),
  kind: z.enum(['joining', 'renewal']),
  period: z.iso.datetime(),
});

type InvoiceJob = z.infer<typeof InvoiceJob>;

export const queueRegistrationInvoice = (tx: Tx, orgId: string, payload: InvoiceJob) =>
  enqueueJob(tx, {
    orgId,
    name: registrationInvoiceJobName,
    payload,
    dedupeKey: `${payload.kind}:${payload.id}:${payload.period}`,
  });

const linkedAccount = and(
  eq(applications.orgId, accounts.orgId),
  eq(applications.customerId, accounts.customerId),
);

const readyApplication = and(
  eq(applications.status, 'submitted'),
  isNull(applications.archivedAt),
  isNotNull(applications.contactId),
);

const hasRenewalInvoice = (review: typeof reviews.$inferSelect) =>
  Boolean(review.renewalInvoiceId && review.renewalInvoiceId !== review.renewalReference);

const readyReview = (review: typeof reviews.$inferSelect, job: InvoiceJob, now: Date) => {
  if (review.rejectedAt || review.holdStatus) return false;

  if (job.kind === 'joining') {
    return (
      review.paymentStatus === 'unpaid' &&
      !review.joiningInvoiceId &&
      review.adminApprovedAt?.toISOString() === job.period
    );
  }

  const validUntil = review.membershipValidUntil;

  return Boolean(
    review.ceoApprovedAt &&
    review.paymentStatus !== 'unpaid' &&
    !hasRenewalInvoice(review) &&
    validUntil?.toISOString() === job.period &&
    renewalIsDue(validUntil, now),
  );
};

const canOpen = async (tx: Tx, job: InvoiceJob) => {
  const [application] = await tx
    .select({ id: applications.id })
    .from(applications)
    .innerJoin(accounts, linkedAccount)
    .where(and(eq(applications.id, job.id), readyApplication))
    .for('update', { of: applications });

  if (!application) return false;

  const [review] = await tx.select().from(reviews).where(eq(reviews.id, application.id));

  return review ? readyReview(review, job, new Date()) : false;
};

export const openRegistrationInvoiceJob = async ({ orgId, payload }: PluginJobDelivery) => {
  const job = InvoiceJob.parse(payload);

  await openQueuedInvoice(orgId, async (tx) =>
    (await canOpen(tx, job)) ? prepareInvoice(tx, job.id, job.kind) : null,
  );
};

const dueThrough = (now: Date) => {
  const lastDay = validThroughJoiningYear(now);

  if (!renewalIsDue(lastDay, now)) lastDay.setUTCFullYear(lastDay.getUTCFullYear() - 1);

  return lastDay;
};

const PAGE_SIZE = 100;

const queueDueRenewals = async (orgId: string, due: Date, after: string | null): Promise<void> => {
  const next = await withOrg(orgId, async (tx) => {
    const rows = await tx
      .select({ id: reviews.id, period: reviews.membershipValidUntil })
      .from(reviews)
      .innerJoin(applications, eq(applications.id, reviews.id))
      .innerJoin(accounts, linkedAccount)
      .where(
        and(
          readyApplication,
          isNull(reviews.rejectedAt),
          isNull(reviews.holdStatus),
          isNotNull(reviews.ceoApprovedAt),
          ne(reviews.paymentStatus, 'unpaid'),
          lte(reviews.membershipValidUntil, due),
          or(
            isNull(reviews.renewalInvoiceId),
            eq(reviews.renewalInvoiceId, reviews.renewalReference),
          ),
          after ? gt(reviews.id, after) : undefined,
        ),
      )
      .orderBy(asc(reviews.id))
      .limit(PAGE_SIZE);

    await rows.reduce(
      (queued, { id, period }) =>
        period
          ? queued.then(() =>
              queueRegistrationInvoice(tx, orgId, {
                id,
                kind: 'renewal',
                period: period.toISOString(),
              }),
            )
          : queued,
      Promise.resolve(),
    );

    return rows.length === PAGE_SIZE ? (rows.at(-1)?.id ?? null) : null;
  });

  if (next) await queueDueRenewals(orgId, due, next);
};

export const queueRegistrationRenewals = ({ orgId }: PluginJobDelivery) =>
  queueDueRenewals(orgId, dueThrough(new Date()), null);
