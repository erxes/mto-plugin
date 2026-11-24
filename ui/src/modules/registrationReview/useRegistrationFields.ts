import {
  IconBuilding,
  IconCalendar,
  IconCalendarDue,
  IconCoin,
  IconId,
  IconMail,
  IconPhone,
  IconProgress,
  IconTag,
  IconWorld,
} from '@tabler/icons-react';
import type { TListFilterField } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { usePaymentStatusLabels, useStaffStatusLabels, useStatusLabels } from './types.ts';

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

const useRegistrationSelectFields = (showType: boolean): TListFilterField[] => {
  const { t } = useTranslation('mto');
  const labels = useRegistrationTypeLabels();
  const statuses = useStatusLabels();
  const staffStatuses = useStaffStatusLabels();
  const payments = usePaymentStatusLabels();

  return [
    ...(showType
      ? [
          {
            path: 'subject.membershipTypeId',
            label: t('registration-type', 'Registration type'),
            type: 'select' as const,
            options: options(labels),
            icon: IconTag,
          },
        ]
      : []),
    {
      path: 'subject.staffStatus',
      label: t('status', 'Status'),
      type: 'select',
      options: options(staffStatuses),
      icon: IconProgress,
    },
    {
      path: 'subject.status',
      label: t('application.review-stage', 'Review stage'),
      type: 'select',
      options: options(statuses),
      icon: IconProgress,
    },
    {
      path: 'subject.paymentStatus',
      label: t('application.payment-status', 'Payment status'),
      type: 'select',
      options: options(payments),
      icon: IconCoin,
    },
  ];
};

export const useRegistrationFields = (showType: boolean): TListFilterField[] => {
  const { t } = useTranslation('mto');
  const selectFields = useRegistrationSelectFields(showType);

  return [
    { path: 'subject.displayName', label: t('name', 'Name'), type: 'text', icon: IconBuilding },
    ...selectFields,
    {
      path: 'subject.registrationNumber',
      label: t('application.registration-number', 'Registration number'),
      type: 'text',
      icon: IconId,
    },
    { path: 'subject.email', label: t('email', 'Email'), type: 'text', icon: IconMail },
    { path: 'subject.phone', label: t('phone', 'Phone'), type: 'text', icon: IconPhone },
    {
      path: 'subject.activityCategory',
      label: t('application.activity-category', 'Activity category'),
      type: 'text',
      icon: IconTag,
    },
    {
      path: 'subject.createdAt',
      label: t('created-at', 'Created at'),
      type: 'date',
      icon: IconCalendar,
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
      path: 'subject.joiningFee',
      label: t('application.joining-fee', 'Joining fee'),
      type: 'number',
      icon: IconCoin,
    },
    {
      path: 'subject.profileBundleTitle',
      label: t('application.profile-bundle', 'Bundle'),
      type: 'text',
      icon: IconTag,
    },
    {
      path: 'subject.profileDomain',
      label: t('application.profile-domain', 'Domain'),
      type: 'text',
      icon: IconWorld,
    },
  ];
};
