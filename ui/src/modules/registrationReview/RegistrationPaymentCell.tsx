import { Badge, RecordTableInlineCell } from 'erxes-ui';
import { type ApplicationRow, usePaymentStatusLabels } from './types.ts';

export const RegistrationPaymentBadge = ({
  payment,
}: {
  payment: ApplicationRow['paymentStatus'];
}) => {
  const labels = usePaymentStatusLabels();

  return <Badge variant={payment === 'unpaid' ? 'warning' : 'success'}>{labels[payment]}</Badge>;
};

export const RegistrationPaymentCell = ({
  payment,
}: {
  payment: ApplicationRow['paymentStatus'] | null;
}) => (
  <RecordTableInlineCell>
    {payment && <RegistrationPaymentBadge payment={payment} />}
  </RecordTableInlineCell>
);
