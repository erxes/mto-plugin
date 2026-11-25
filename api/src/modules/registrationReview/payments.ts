import { Invoice } from '@erxes/core-contract';
import { passCoreError } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { z } from 'zod';
import { PLUGIN } from '#/config.ts';
import { core, PERMISSIONS } from '#/core.ts';
import { type Tx, withOrg } from '#/db/client.ts';
import { logger } from '#/logger.ts';
import { callsCore } from '#/orpc.ts';
import {
  matchesInvoice,
  type PaymentAttempt,
  prepareInvoice,
  readAttempt,
  reconcileInvoice,
  registrationCurrency,
  registrationInvoiceReference,
  releaseRefusedInvoice,
} from './paymentState.ts';

const Kind = z.enum(['joining', 'renewal']);

const Metadata = z.object({ mtoInvoiceKey: z.string().min(1), mtoInvoiceKind: Kind });

const PaidEvent = z.object({
  source: z.literal(PLUGIN),
  method: z.literal('gateway'),
  referenceType: z.literal(registrationInvoiceReference),
  referenceId: z.string().min(1).max(100),
  invoiceId: z.string().min(1).max(64),
  currency: z.literal(registrationCurrency),
  amount: z.int().positive(),
  paidAmount: z.int().positive(),
  metadata: Metadata,
});

const InvoiceDetails = Invoice.pick({
  id: true,
  amount: true,
  currency: true,
  status: true,
  expiresAt: true,
}).extend({
  paymentUrl: z.url({ protocol: /^https?$/ }).nullable(),
  qrImage: z.string().nullable(),
  refundableAmount: Invoice.shape.refundable.shape.amount,
  refundKind: Invoice.shape.refundable.shape.gateway,
});

const safeUrl = (value: string | null) => {
  const url = value ? URL.parse(value) : null;

  if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password)
    return null;

  return url.href;
};

const qrPng = (value: string | null) =>
  value &&
  value.length <= 262_144 &&
  /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(value)
    ? value
    : null;

const details = ({ id, amount, currency, status, expiresAt, payment, refundable }: Invoice) => ({
  id,
  amount,
  currency,
  status,
  expiresAt: new Date(expiresAt),
  paymentUrl:
    status === 'pending'
      ? (safeUrl(payment.shortUrl) ??
        payment.links.map(({ link }) => safeUrl(link)).find(Boolean) ??
        null)
      : null,
  qrImage: status === 'pending' ? qrPng(payment.qrImage) : null,
  refundableAmount: refundable.amount,
  refundKind: refundable.gateway,
});

const closedUnpaid = new Set<Invoice['status']>(['cancelled', 'expired', 'failed']);

const refused = new Set([
  'CURRENCY_NOT_SUPPORTED',
  'GATEWAY_NOT_ALLOWED',
  'GATEWAY_REFUSED',
  'INVALID_INPUT',
  'NO_GATEWAY',
  'NOT_ALLOWED',
  'NOT_IN_PLAN',
  'ORGANIZATION_DISABLED',
  'READ_ONLY',
  'SCOPE_REQUIRED',
]);

const isRefused = (error: unknown): error is ORPCError<string, unknown> =>
  error instanceof ORPCError && typeof error.code === 'string' && refused.has(error.code);

const getInvoice = (orgId: string, invoiceId: string) =>
  core
    .forOrg(orgId)
    .payments.getInvoice({ id: invoiceId }, { signal: AbortSignal.timeout(60_000) })
    .catch(passCoreError('payments'));

type InOrg = <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>;

const createInvoice = async (orgId: string, inOrg: InOrg, attempt: PaymentAttempt) => {
  try {
    return await core.forOrg(orgId).payments.createInvoice(
      {
        amount: attempt.amount,
        currency: registrationCurrency,
        description:
          attempt.kind === 'joining' ? 'MTO membership registration' : 'MTO membership renewal',
        referenceType: registrationInvoiceReference,
        referenceId: attempt.id,
        dedupeKey: attempt.key,
        metadata: { mtoInvoiceKey: attempt.key, mtoInvoiceKind: attempt.kind },
      },
      { signal: AbortSignal.timeout(60_000) },
    );
  } catch (error: unknown) {
    if (isRefused(error)) {
      await inOrg((tx) => releaseRefusedInvoice(tx, attempt));

      if (error.code === 'GATEWAY_REFUSED') {
        throw new ORPCError('GATEWAY_REFUSED', {
          status: 400,
          message: 'The payment gateway refused the invoice',
          cause: error,
        });
      }
    }

    return passCoreError('payments')(error);
  }
};

const assertInvoiceMatch = (invoice: Invoice, attempt: PaymentAttempt) => {
  if (!matchesInvoice(invoice, attempt)) {
    throw new ORPCError('BAD_GATEWAY', {
      message: 'Core returned an invoice that does not match the registration',
    });
  }
};

export const openQueuedInvoice = async (
  orgId: string,
  prepare: (tx: Tx) => Promise<PaymentAttempt | null>,
) => {
  const inOrg: InOrg = (fn) => withOrg(orgId, fn);
  const attempt = await inOrg(prepare);

  if (!attempt || attempt.invoiceId) return;

  const invoice = await createInvoice(orgId, inOrg, attempt).catch((error: unknown) => {
    if (!isRefused(error)) throw error;

    logger.info(
      { orgId, registrationId: attempt.id, kind: attempt.kind, code: error.code },
      'Registration invoice could not be opened',
    );

    return null;
  });

  if (!invoice) return;

  assertInvoiceMatch(invoice, attempt);
  await inOrg((tx) => reconcileInvoice(tx, attempt, invoice, null));
};

const issueInvoice = callsCore(PERMISSIONS.registrations.manage)
  .route({
    method: 'POST',
    summary:
      'Issue the joining or renewal invoice of a registration in MNT, or return the open one, replacing it when it expired, failed or was cancelled',
  })
  .input(z.strictObject({ id: z.string().trim().min(1).max(100), kind: Kind }))
  .output(InvoiceDetails)
  .handler(async ({ input: { id, kind }, context: { inOrg, member } }) => {
    let attempt = await inOrg((tx) => prepareInvoice(tx, id, kind));
    let invoice = attempt.invoiceId ? await getInvoice(member.orgId, attempt.invoiceId) : null;

    if (invoice) assertInvoiceMatch(invoice, attempt);

    if (invoice && closedUnpaid.has(invoice.status)) {
      const previous = attempt;

      attempt = await inOrg((tx) => prepareInvoice(tx, id, kind, previous));
      invoice = null;
    }

    invoice ??= await createInvoice(member.orgId, inOrg, attempt);
    assertInvoiceMatch(invoice, attempt);

    const saved = await inOrg((tx) => reconcileInvoice(tx, attempt, invoice, member.userId));

    if (!saved)
      throw new ORPCError('CONFLICT', { message: 'The registration invoice changed. Try again.' });

    return details(invoice);
  });

export const applyRegistrationPaidEvent = async (orgId: string, payload: unknown) => {
  const parsed = PaidEvent.safeParse(payload);

  if (!parsed.success) return;

  const { referenceId, invoiceId, amount, paidAmount, metadata } = parsed.data;

  if (paidAmount !== amount) return;

  const attempt = await withOrg(orgId, (tx) =>
    readAttempt(tx, referenceId, metadata.mtoInvoiceKind),
  );

  if (
    !attempt ||
    attempt.amount !== amount ||
    attempt.key !== metadata.mtoInvoiceKey ||
    (attempt.invoiceId && attempt.invoiceId !== invoiceId)
  )
    return;

  const invoice = await getInvoice(orgId, invoiceId);

  if (invoice.id !== invoiceId || !matchesInvoice(invoice, attempt) || invoice.status !== 'paid')
    return;

  await withOrg(orgId, (tx) => reconcileInvoice(tx, attempt, invoice, null));
};

export const registrationReviewPayments = { issueInvoice };
