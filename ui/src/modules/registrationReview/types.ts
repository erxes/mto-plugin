import type { Client } from '@mto/api';
import { useTranslation } from 'react-i18next';

export type Application = Awaited<ReturnType<Client['registrations']['get']>>;

export type ApplicationRow = Awaited<ReturnType<Client['registrations']['list']>>['items'][number];

export type StaffRegistrationStatus = NonNullable<ApplicationRow['staffStatus']>;

export const APPLICATION_TYPE = 'mto:registration';

const statusVariants: Partial<
  Record<ApplicationRow['status'] | StaffRegistrationStatus, 'success' | 'warning' | 'destructive'>
> = {
  admin_pending: 'destructive',
  ceo_pending: 'destructive',
  pending: 'destructive',
  active: 'success',
  expired: 'warning',
  suspended: 'destructive',
  rejected: 'destructive',
};

export const registrationStatusVariant = (
  status: ApplicationRow['status'] | StaffRegistrationStatus,
) => statusVariants[status] ?? 'secondary';

export const useStatusLabels = () => {
  const { t } = useTranslation('mto');

  return {
    draft: t('application.draft', 'Draft'),
    admin_pending: t('application.admin-pending', 'Waiting for admin'),
    ceo_pending: t('application.ceo-pending', 'Waiting for executive director'),
    payment_pending: t('application.payment-pending', 'Waiting for payment'),
    active: t('active', 'Active'),
    expired: t('application.expired', 'Expired'),
    materials_ended: t('application.materials-ended', 'Missing materials'),
    suspended: t('application.suspended', 'Suspended'),
    rejected: t('event-rejected', 'Rejected'),
    archived: t('application.archived', 'Archived'),
  } satisfies Record<ApplicationRow['status'], string>;
};

export const useStaffStatusLabels = () => {
  const { t } = useTranslation('mto');
  const statuses = useStatusLabels();

  return {
    active: statuses.active,
    expired: statuses.expired,
    materials_ended: statuses.materials_ended,
    pending: t('application.columns.pending', 'Pending'),
    suspended: statuses.suspended,
  } satisfies Record<StaffRegistrationStatus, string>;
};

export const usePaymentStatusLabels = () => {
  const { t } = useTranslation('mto');

  return {
    unpaid: t('application.unpaid', 'Unpaid'),
    manual_verified: t('application.manual-verified', 'Manually verified'),
    paid: t('application.paid', 'Paid'),
  } satisfies Record<ApplicationRow['paymentStatus'], string>;
};
