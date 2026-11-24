import { IconCheck } from '@tabler/icons-react';
import { Badge, Command, PopoverScoped, RecordTableInlineCell } from 'erxes-ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type ApplicationRow,
  type StaffRegistrationStatus,
  registrationStatusVariant,
  useStaffStatusLabels,
  useStatusLabels,
} from './types.ts';
import { useRegistrationStatusChange } from './useRegistrationStatusChange.ts';

const statuses: StaffRegistrationStatus[] = [
  'active',
  'expired',
  'materials_ended',
  'pending',
  'suspended',
];

const statusDot = {
  active: 'bg-success',
  expired: 'bg-warning',
  materials_ended: 'bg-muted-foreground',
  pending: 'bg-destructive',
  suspended: 'bg-background border border-foreground',
} satisfies Record<StaffRegistrationStatus, string>;

export const RegistrationStatusOptions = ({
  current,
  onChange,
}: {
  current: StaffRegistrationStatus;
  onChange: (status: StaffRegistrationStatus) => void;
}) => {
  const labels = useStaffStatusLabels();

  return (
    <Command shouldFilter={false}>
      <Command.List>
        {statuses.map((status) => (
          <Command.Item
            key={status}
            value={status}
            disabled={status === current}
            onSelect={() => onChange(status)}
          >
            <span
              className={`size-2 shrink-0 rounded-full ${statusDot[status]}`}
              aria-hidden="true"
            />
            <span>{labels[status]}</span>
            {status === current && <IconCheck className="ml-auto size-4" aria-hidden="true" />}
          </Command.Item>
        ))}
      </Command.List>
    </Command>
  );
};

const EditableStatus = ({ id, status }: { id: string; status: StaffRegistrationStatus }) => {
  const { t } = useTranslation('mto');
  const labels = useStaffStatusLabels();
  const badgeId = useId();
  const [open, setOpen] = useState(false);
  const change = useRegistrationStatusChange(id);

  const select = (next: StaffRegistrationStatus) => {
    setOpen(false);
    change.mutate(next);
  };

  return (
    <PopoverScoped scope={`mto.registration.status.${id}`} open={open} onOpenChange={setOpen}>
      <RecordTableInlineCell.Trigger
        aria-label={t('application.change-registration-status', 'Change registration status')}
        aria-labelledby={undefined}
        aria-describedby={badgeId}
        disabled={change.isPending}
      >
        <Badge id={badgeId} variant={registrationStatusVariant(status)}>
          {labels[status]}
        </Badge>
      </RecordTableInlineCell.Trigger>
      <RecordTableInlineCell.Content>
        <RegistrationStatusOptions current={status} onChange={select} />
      </RecordTableInlineCell.Content>
    </PopoverScoped>
  );
};

export const RegistrationStatusCell = ({
  id,
  status,
  staffStatus,
  canManage,
}: {
  id: string | null;
  status: ApplicationRow['status'] | null;
  staffStatus: StaffRegistrationStatus | null;
  canManage: boolean;
}) => {
  const { t } = useTranslation('mto');
  const labels = useStatusLabels();
  const staffLabels = useStaffStatusLabels();

  if (id && staffStatus && canManage) return <EditableStatus id={id} status={staffStatus} />;

  const current = staffStatus ?? status;

  return (
    <RecordTableInlineCell>
      {current ? (
        <Badge variant={registrationStatusVariant(current)}>
          {staffStatus ? staffLabels[staffStatus] : status && labels[status]}
        </Badge>
      ) : (
        <span className="text-muted-foreground">{t('application.not-started', 'Not started')}</span>
      )}
    </RecordTableInlineCell>
  );
};
