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
  suspended: 'bg-foreground',
} satisfies Record<StaffRegistrationStatus, string>;

export const RegistrationStatusDot = ({ status }: { status: StaffRegistrationStatus }) => (
  <span className={`size-2 shrink-0 rounded-full ${statusDot[status]}`} aria-hidden="true" />
);

export const StaffStatusBadge = ({ status }: { status: StaffRegistrationStatus }) => {
  const labels = useStaffStatusLabels();

  return (
    <Badge variant={registrationStatusVariant(status)}>
      <RegistrationStatusDot status={status} />
      {labels[status]}
    </Badge>
  );
};

const useWaitingSteps = (): Partial<Record<ApplicationRow['status'], string>> => {
  const { t } = useTranslation('mto');

  return {
    admin_pending: t('application.approval.admin', 'Admin'),
    ceo_pending: t('application.approval.ceo', 'Chief executive'),
    payment_pending: t('application.payment', 'Payment'),
    rejected: t('event-rejected', 'Rejected'),
  };
};

const StaffStatus = ({
  status,
  stage,
}: {
  status: StaffRegistrationStatus;
  stage: ApplicationRow['status'] | null;
}) => {
  const steps = useWaitingSteps();
  const step = status === 'pending' && stage ? steps[stage] : undefined;

  return (
    <>
      <StaffStatusBadge status={status} />
      {step && <span className="truncate text-xs text-muted-foreground">{step}</span>}
    </>
  );
};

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
            <RegistrationStatusDot status={status} />
            <span>{labels[status]}</span>
            {status === current && <IconCheck className="ml-auto size-4" aria-hidden="true" />}
          </Command.Item>
        ))}
      </Command.List>
    </Command>
  );
};

const EditableStatus = ({
  id,
  status,
  stage,
}: {
  id: string;
  status: StaffRegistrationStatus;
  stage: ApplicationRow['status'] | null;
}) => {
  const { t } = useTranslation('mto');
  const valueId = useId();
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
        aria-describedby={valueId}
        disabled={change.isPending}
      >
        <span id={valueId} className="flex min-w-0 items-center gap-2">
          <StaffStatus status={status} stage={stage} />
        </span>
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

  if (id && staffStatus && canManage)
    return <EditableStatus id={id} status={staffStatus} stage={status} />;

  if (staffStatus)
    return (
      <RecordTableInlineCell>
        <StaffStatus status={staffStatus} stage={status} />
      </RecordTableInlineCell>
    );

  return (
    <RecordTableInlineCell>
      {status ? (
        <Badge variant={registrationStatusVariant(status)}>{labels[status]}</Badge>
      ) : (
        <span className="text-muted-foreground">{t('application.not-started', 'Not started')}</span>
      )}
    </RecordTableInlineCell>
  );
};
