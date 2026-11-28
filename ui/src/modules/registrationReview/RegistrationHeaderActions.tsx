import { IconChevronDown } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Popover, PopoverScoped, type TRecordSlotProps } from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { orpc } from '~/orpc.ts';
import { RegistrationPaymentBadge } from './RegistrationPaymentCell.tsx';
import {
  RegistrationStatusDot,
  RegistrationStatusOptions,
  StaffStatusBadge,
} from './RegistrationStatusCell.tsx';
import {
  type StaffRegistrationStatus,
  registrationStatusVariant,
  useStaffStatusLabels,
  useStatusLabels,
} from './types.ts';
import { useRegistrationStatusChange } from './useRegistrationStatusChange.ts';

const HeaderStatusPicker = ({ id, status }: { id: string; status: StaffRegistrationStatus }) => {
  const { t } = useTranslation('mto');
  const labels = useStaffStatusLabels();
  const change = useRegistrationStatusChange(id);
  const [open, setOpen] = useState(false);

  const select = (next: StaffRegistrationStatus) => {
    setOpen(false);
    change.mutate(next);
  };

  return (
    <PopoverScoped
      scope={`mto.registration.header-status.${id}`}
      open={open}
      onOpenChange={setOpen}
    >
      <Popover.Trigger
        render={<Button type="button" size="sm" variant="outline" disabled={change.isPending} />}
        aria-label={t('application.change-registration-status', 'Change registration status')}
      >
        <RegistrationStatusDot status={status} />
        {labels[status]}
        <IconChevronDown aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Content align="end" variant="flush" className="w-56">
        <RegistrationStatusOptions current={status} onChange={select} />
      </Popover.Content>
    </PopoverScoped>
  );
};

export const RegistrationHeaderActions = ({ contentId }: TRecordSlotProps) => {
  const labels = useStatusLabels();
  const { data } = useQuery(orpc.registrations.get.queryOptions({ input: { id: contentId } }));
  const access = useQuery(orpc.registrations.access.queryOptions({ input: {} }));

  if (!data) return null;

  const { staffStatus, status, paymentStatus } = data;

  return (
    <div className="flex items-center gap-2">
      <RegistrationPaymentBadge payment={paymentStatus} />
      {access.data?.canManage && staffStatus ? (
        <HeaderStatusPicker id={contentId} status={staffStatus} />
      ) : staffStatus ? (
        <StaffStatusBadge status={staffStatus} />
      ) : (
        <Badge variant={registrationStatusVariant(status)}>{labels[status]}</Badge>
      )}
    </div>
  );
};
