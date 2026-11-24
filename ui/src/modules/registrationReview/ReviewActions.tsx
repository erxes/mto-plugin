import { IconArchive } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Input, PanelSection, Textarea, useConfirm } from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { orpc } from '~/orpc.ts';
import { invalidateRegistrationQueries } from './cache.ts';
import { PaymentInvoice } from './PaymentInvoice.tsx';
import type { Application } from './types.ts';

type Action = () => Promise<{ id: string }>;

const useReviewMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (action: Action) => action(),
    onSuccess: () => invalidateRegistrationQueries(queryClient),
  });
};

type Change = ReturnType<typeof useReviewMutation>;

const DecisionForm = ({
  id,
  paymentStatus,
  change,
}: {
  id: string;
  paymentStatus: Application['paymentStatus'];
  change: Change;
}) => {
  const { t } = useTranslation('mto');
  const { confirm } = useConfirm();
  const [reason, setReason] = useState('');

  const apply = () => change.mutate(() => orpc.registrations.reject.call({ id, reason }));

  const reject = () => {
    if (paymentStatus === 'unpaid') {
      apply();

      return;
    }

    void confirm({
      message: t('application.reject-paid', 'Reject this paid application?'),
      options: {
        description: t('application.refund-manually', 'Process any refund separately.'),
      },
    }).then(apply);
  };

  return (
    <div className="grid gap-2">
      <Textarea
        aria-label={t('rejection-reason', 'Rejection reason')}
        placeholder={t('rejection-reason', 'Rejection reason')}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={change.isPending}
          onClick={() => change.mutate(() => orpc.registrations.approve.call({ id }))}
        >
          {t('application.approve', 'Approve registration')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={change.isPending || !reason.trim()}
          onClick={reject}
        >
          {t('application.reject', 'Reject')}
        </Button>
      </div>
    </div>
  );
};

const ManualPaymentForm = ({
  id,
  joining,
  change,
}: {
  id: string;
  joining: boolean;
  change: Change;
}) => {
  const { t } = useTranslation('mto');
  const [reference, setReference] = useState('');

  const verify = () =>
    change.mutate(() =>
      joining
        ? orpc.registrations.verifyManualPayment.call({ id, reference })
        : orpc.registrations.verifyManualRenewal.call({ id, reference }),
    );

  return (
    <div className="flex flex-wrap items-center gap-2 py-2">
      <Input
        aria-label={t('application.payment-reference', 'Payment reference')}
        placeholder={t('application.payment-reference', 'Payment reference')}
        value={reference}
        maxLength={500}
        disabled={change.isPending}
        onChange={(event) => setReference(event.target.value)}
        className="min-w-32 flex-1"
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={!reference.trim() || change.isPending}
        onClick={verify}
      >
        {joining
          ? t('application.verify-payment', 'Verify manual payment')
          : t('application.verify-renewal', 'Verify manual renewal')}
      </Button>
    </div>
  );
};

export const useRegistrationArchive = (id: string) => {
  const { t } = useTranslation('mto');
  const { confirm } = useConfirm();
  const change = useReviewMutation();

  const archive = () =>
    void confirm({
      message: t('application.archive-confirm', 'Move this application to the archive?'),
    }).then(() => change.mutate(() => orpc.registrations.archive.call({ id })));

  return { archive, error: change.error, pending: change.isPending };
};

export const RegistrationArchive = ({ application }: { application: Application }) => {
  const { t } = useTranslation('mto');
  const { archive, error, pending } = useRegistrationArchive(application.id);

  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant="ghost"
        tone="destructive"
        disabled={pending}
        onClick={archive}
      >
        <IconArchive />
        {t('application.archive', 'Archive')}
      </Button>
      {error && (
        <span className="text-sm text-destructive-text" role="alert">
          {error.message}
        </span>
      )}
    </div>
  );
};

const RegistrationPaymentActions = ({
  application,
  change,
}: {
  application: Application;
  change: Change;
}) => {
  const { id, status } = application;

  const canSettle =
    !!application.adminApprovedAt &&
    application.paymentStatus === 'unpaid' &&
    (status === 'ceo_pending' || status === 'payment_pending');

  const canRenew = application.renewalDue && (status === 'active' || status === 'expired');

  if (!canSettle && !canRenew) return null;

  const invoicePending = canSettle
    ? application.joiningInvoicePending
    : application.renewalInvoicePending;

  const kind = canSettle ? 'joining' : 'renewal';

  return (
    <>
      <PaymentInvoice key={kind} id={id} joining={canSettle} pending={invoicePending} />
      {!invoicePending && (
        <ManualPaymentForm key={kind} id={id} joining={canSettle} change={change} />
      )}
    </>
  );
};

export const ReviewActions = ({
  application,
  isCeo,
}: {
  application: Application;
  isCeo: boolean;
}) => {
  const { t } = useTranslation('mto');
  const change = useReviewMutation();
  const { id, status } = application;

  const canDecide =
    application.staffStatus === 'pending' &&
    (status === 'admin_pending' || (status === 'ceo_pending' && isCeo));

  if (status === 'archived') return null;

  return (
    <PanelSection title={t('application.review', 'Review')}>
      {change.error && (
        <p role="alert" className="text-sm text-destructive-text">
          {change.error.message}
        </p>
      )}
      {canDecide && (
        <DecisionForm id={id} paymentStatus={application.paymentStatus} change={change} />
      )}
      {status === 'rejected' && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={change.isPending}
          onClick={() => change.mutate(() => orpc.registrations.reopen.call({ id }))}
        >
          {t('application.reopen', 'Reopen')}
        </Button>
      )}
      <RegistrationPaymentActions key={id} application={application} change={change} />
    </PanelSection>
  );
};
