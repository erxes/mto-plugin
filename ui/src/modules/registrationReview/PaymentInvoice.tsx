import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { orpc } from '~/orpc.ts';
import { invalidateRegistrationQueries } from './cache.ts';

export const PaymentInvoice = ({
  id,
  joining,
  pending,
}: {
  id: string;
  joining: boolean;
  pending: boolean;
}) => {
  const { t } = useTranslation('mto');
  const queryClient = useQueryClient();

  const invoice = useMutation(
    orpc.registrations.issueInvoice.mutationOptions({
      onSettled: () => invalidateRegistrationQueries(queryClient),
    }),
  );

  return (
    <div className="grid gap-2 py-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="w-fit"
        disabled={invoice.isPending}
        onClick={() => invoice.mutate({ id, kind: joining ? 'joining' : 'renewal' })}
      >
        {pending
          ? t('application.retrieve-invoice', 'Open payment invoice')
          : t('application.issue-invoice', 'Issue payment invoice')}
      </Button>
      {invoice.data?.paymentUrl && (
        <a
          href={invoice.data.paymentUrl}
          target="_blank"
          rel="noreferrer"
          className="w-fit underline"
        >
          {t('application.open-payment', 'Open payment link')}
        </a>
      )}
      {invoice.data?.qrImage && (
        <img
          src={invoice.data.qrImage}
          width={160}
          height={160}
          alt={t('application.payment-qr', 'Payment QR code')}
        />
      )}
      {invoice.error && (
        <p role="alert" className="text-sm text-destructive-text">
          {invoice.error.message}
        </p>
      )}
    </div>
  );
};
