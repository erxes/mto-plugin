import { IconArchive, IconArchiveOff, IconCheck, IconX } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Input, Popover, Textarea, useConfirm } from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { orpc } from '~/orpc.ts';
import { invalidateRegistrationQueries } from './cache.ts';
import { PaymentInvoice } from './PaymentInvoice.tsx';
import type { Application } from './types.ts';

type Action = () => Promise<{ id: string }>;

export const useReviewMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (action: Action) => action(),
    onSuccess: () => invalidateRegistrationQueries(queryClient),
  });
};

export type Change = ReturnType<typeof useReviewMutation>;

const RejectRegistration = ({
  application,
  change,
}: {
  application: Application;
  change: Change;
}) => {
  const { t } = useTranslation('mto');
  const { confirm } = useConfirm();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');

  const apply = () =>
    change.mutate(() => orpc.registrations.reject.call({ id: application.id, reason }), {
      onSuccess: () => {
        setOpen(false);
        setReason('');
      },
    });

  const reject = () => {
    if (application.paymentStatus === 'unpaid') {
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
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <Button
            type="button"
            variant="outline"
            tone="destructive"
            size="sm"
            disabled={change.isPending}
          >
            <IconX />
            {t('application.reject', 'Reject')}
          </Button>
        }
      />
      <Popover.Content align="start">
        <form
          className="flex flex-col gap-2"
          onSubmit={(submission) => {
            submission.preventDefault();
            submission.stopPropagation();

            if (reason.trim() && !change.isPending) reject();
          }}
        >
          <Textarea
            aria-label={t('rejection-reason', 'Rejection reason')}
            placeholder={t('rejection-reason', 'Rejection reason')}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            required
            maxLength={2000}
          />
          <Button
            type="submit"
            variant="destructive"
            size="sm"
            disabled={!reason.trim() || change.isPending}
          >
            {t('application.reject', 'Reject')}
          </Button>
        </form>
      </Popover.Content>
    </Popover>
  );
};

export const DecisionForm = ({
  application,
  ceo,
  canAct,
  canManage,
  change,
}: {
  application: Application;
  ceo: boolean;
  canAct: boolean;
  canManage: boolean;
  change: Change;
}) => {
  const { t } = useTranslation('mto');
  const { confirm } = useConfirm();

  if (!canAct)
    return canManage ? (
      <p className="text-xs text-muted-foreground">
        {t('application.approval.waiting-on-ceo', "Waiting for the chief executive's approval.")}
      </p>
    ) : null;

  const label = ceo
    ? t('application.approval.confirm', 'Confirm')
    : t('application.approve', 'Approve');

  const approve = () =>
    void confirm({
      message: ceo
        ? t('application.approval.confirm-ceo', 'Give final confirmation to this registration?')
        : t(
            'application.approval.confirm-admin',
            'Approve this registration and send it to the chief executive?',
          ),
      options: { okLabel: label },
    }).then(() => change.mutate(() => orpc.registrations.approve.call({ id: application.id })));

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" disabled={change.isPending} onClick={approve}>
        <IconCheck />
        {label}
      </Button>
      <RejectRegistration application={application} change={change} />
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

  const restore = () =>
    void confirm({
      message: t('application.restore-confirm', 'Restore this application from the archive?'),
    }).then(() => change.mutate(() => orpc.registrations.restore.call({ id })));

  return { archive, restore, error: change.error, pending: change.isPending };
};

export const RegistrationArchive = ({ application }: { application: Application }) => {
  const { t } = useTranslation('mto');
  const { archive, restore, error, pending } = useRegistrationArchive(application.id);

  return (
    <div className="flex items-center gap-2">
      {application.archivedAt ? (
        <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={restore}>
          <IconArchiveOff />
          {t('application.restore', 'Restore')}
        </Button>
      ) : (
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
      )}
      {error && (
        <span className="text-sm text-destructive-text" role="alert">
          {error.message}
        </span>
      )}
    </div>
  );
};

export const RegistrationPaymentActions = ({ application }: { application: Application }) => {
  const change = useReviewMutation();
  const { id, status } = application;

  const canSettle =
    !!application.ceoApprovedAt &&
    application.paymentStatus === 'unpaid' &&
    status === 'payment_pending';

  const canRenew = application.renewalDue && (status === 'active' || status === 'expired');

  if (!canSettle && !canRenew) return null;

  const invoicePending = canSettle
    ? application.joiningInvoicePending
    : application.renewalInvoicePending;

  const kind = canSettle ? 'joining' : 'renewal';

  return (
    <>
      {change.error && (
        <p role="alert" className="text-sm text-destructive-text">
          {change.error.message}
        </p>
      )}
      <PaymentInvoice
        key={`${kind}-invoice`}
        id={id}
        joining={canSettle}
        pending={invoicePending}
      />
      {!invoicePending && (
        <ManualPaymentForm key={`${kind}-manual`} id={id} joining={canSettle} change={change} />
      )}
    </>
  );
};
