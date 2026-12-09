import {
  IconCalendar,
  IconCalendarDue,
  IconCoin,
  IconPackage,
  IconProgress,
  IconWorld,
} from '@tabler/icons-react';
import { RecordTable, RecordTableInlineCell, TextOverflowTooltip } from 'erxes-ui';
import type { RecordTableColumnDef, TListFilterField } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import {
  RegistrationDateCell,
  RegistrationValidUntilCell,
} from '@/registrationReview/RegistrationDateCells.tsx';
import { RegistrationPaymentCell } from '@/registrationReview/RegistrationPaymentCell.tsx';
import { RegistrationStatusCell } from '@/registrationReview/RegistrationStatusCell.tsx';
import {
  usePaymentStatusLabels,
  useStaffStatusLabels,
  useStatusLabels,
} from '@/registrationReview/types.ts';
import type { ContactListItem } from './useContacts.ts';

export type ContactRow = ContactListItem & { id: string };

const ProfileValue = ({ value }: { value: string | null }) => (
  <RecordTableInlineCell>{value && <TextOverflowTooltip value={value} />}</RecordTableInlineCell>
);

export const useContactRegistrationColumns = (
  showOrganizationFields: boolean,
  canManage: boolean,
): RecordTableColumnDef<ContactRow>[] => {
  const { t } = useTranslation('mto');
  const dates = useRegistrationDateColumns();
  const profile = useContactProfileColumns();

  return [
    {
      id: 'applicationStatus',
      size: 170,
      header: () => <RecordTable.InlineHead icon={IconProgress} label={t('status', 'Status')} />,
      cell: ({ row }) => (
        <RegistrationStatusCell
          id={row.original.applicationId}
          status={row.original.applicationStatus}
          canManage={canManage}
          staffStatus={row.original.applicationStaffStatus}
        />
      ),
    },
    {
      id: 'paymentStatus',
      size: 165,
      header: () => (
        <RecordTable.InlineHead
          icon={IconCoin}
          label={t('application.columns.payment', 'Payment')}
        />
      ),
      cell: ({ row }) => <RegistrationPaymentCell payment={row.original.paymentStatus} />,
    },
    ...dates,
    ...(showOrganizationFields ? profile : []),
  ];
};

const useRegistrationDateColumns = (): RecordTableColumnDef<ContactRow>[] => {
  const { t } = useTranslation('mto');

  return [
    {
      id: 'membershipValidUntil',
      size: 145,
      header: () => (
        <RecordTable.InlineHead
          icon={IconCalendarDue}
          label={t('application.columns.valid-until', 'Valid Until')}
        />
      ),
      cell: ({ row }) => <RegistrationValidUntilCell value={row.original.membershipValidUntil} />,
    },
    {
      id: 'applicationCreatedAt',
      size: 160,
      header: () => (
        <RecordTable.InlineHead icon={IconCalendar} label={t('application.columns.date', 'Date')} />
      ),
      cell: ({ row }) => <RegistrationDateCell value={row.original.applicationCreatedAt} />,
    },
  ];
};

const useContactProfileColumns = (): RecordTableColumnDef<ContactRow>[] => {
  const { t } = useTranslation('mto');

  return [
    {
      id: 'profileBundleTitle',
      size: 155,
      header: () => (
        <RecordTable.InlineHead
          icon={IconPackage}
          label={t('application.columns.bundle-name', 'Bundle Name')}
        />
      ),
      cell: ({ row }) => <ProfileValue value={row.original.profileBundleTitle} />,
    },
    {
      id: 'profileDomain',
      size: 175,
      header: () => (
        <RecordTable.InlineHead
          icon={IconWorld}
          label={t('application.profile-domain', 'Domain')}
        />
      ),
      cell: ({ row }) => <ProfileValue value={row.original.profileDomain} />,
    },
  ];
};

export const useContactRegistrationFilters = (): TListFilterField[] => {
  const { t } = useTranslation('mto');
  const staffStatuses = useStaffStatusLabels();
  const statuses = useStatusLabels();
  const payments = usePaymentStatusLabels();

  return [
    {
      path: 'subject.applicationStaffStatus',
      label: t('status', 'Status'),
      type: 'select',
      icon: IconProgress,
      options: Object.entries(staffStatuses).map(([value, label]) => ({ value, label })),
    },
    {
      path: 'subject.applicationStatus',
      label: t('application.review-stage', 'Review stage'),
      type: 'select',
      icon: IconProgress,
      options: Object.entries(statuses).map(([value, label]) => ({ value, label })),
    },
    {
      path: 'subject.paymentStatus',
      label: t('application.payment-status', 'Payment status'),
      type: 'select',
      icon: IconCoin,
      options: Object.entries(payments).map(([value, label]) => ({ value, label })),
    },
    {
      path: 'subject.membershipValidUntil',
      label: t('application.valid-through', 'Valid through'),
      type: 'date',
      icon: IconCalendarDue,
    },
    {
      path: 'subject.paidAt',
      label: t('application.paid-at', 'Paid on'),
      type: 'date',
      icon: IconCalendar,
    },
    {
      path: 'subject.applicationCreatedAt',
      label: t('application.columns.date', 'Date'),
      type: 'date',
      icon: IconCalendar,
    },
  ];
};
