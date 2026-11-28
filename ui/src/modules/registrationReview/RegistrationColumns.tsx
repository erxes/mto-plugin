import {
  IconBuilding,
  IconBuildingStore,
  IconArchive,
  IconCalendar,
  IconCalendarDue,
  IconCoin,
  IconMail,
  IconPackage,
  IconPhone,
  IconProgress,
  IconTag,
  IconWorld,
} from '@tabler/icons-react';
import {
  DropdownMenu,
  RecordTable,
  RecordTableInlineCell,
  TextOverflowTooltip,
  type RecordTableColumnDef,
} from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { ContentRowMenu } from '~/components/ContentRowMenu.tsx';
import { RegistrationDateCell, RegistrationValidUntilCell } from './RegistrationDateCells.tsx';
import { RegistrationPaymentCell } from './RegistrationPaymentCell.tsx';
import { RegistrationStatusCell } from './RegistrationStatusCell.tsx';
import { useRegistrationArchive } from './ReviewActions.tsx';
import type { ApplicationRow } from './types.ts';

const TextCell = ({ value }: { value: string | null }) => (
  <RecordTableInlineCell>{value && <TextOverflowTooltip value={value} />}</RecordTableInlineCell>
);

const RecordActions = ({
  id,
  open,
  canArchive,
}: {
  id: string;
  open: (id: string) => void;
  canArchive: boolean;
}) => {
  const { t } = useTranslation('mto');
  const { archive, error, pending } = useRegistrationArchive(id);

  return (
    <ContentRowMenu label={t('record-actions', 'Record actions')}>
      <DropdownMenu.Item onClick={() => open(id)}>{t('open', 'Open')}</DropdownMenu.Item>
      {canArchive && (
        <DropdownMenu.Item variant="destructive" disabled={pending} onClick={archive}>
          <IconArchive />
          {t('application.archive', 'Archive')}
        </DropdownMenu.Item>
      )}
      {error && (
        <span role="alert" className="px-2 text-xs text-destructive-text">
          {error.message}
        </span>
      )}
    </ContentRowMenu>
  );
};

const useRegistrationDetailColumns = (
  showOrganizations: boolean,
): RecordTableColumnDef<ApplicationRow>[] => {
  const { t } = useTranslation('mto');

  const dates: RecordTableColumnDef<ApplicationRow>[] = [
    {
      id: 'createdAt',
      accessorKey: 'createdAt',
      size: 170,
      header: () => (
        <RecordTable.InlineHead icon={IconCalendar} label={t('application.columns.date', 'Date')} />
      ),
      cell: ({ row }) => <RegistrationDateCell value={row.original.createdAt} />,
    },
    {
      id: 'membershipValidUntil',
      accessorKey: 'membershipValidUntil',
      size: 160,
      header: () => (
        <RecordTable.InlineHead
          icon={IconCalendarDue}
          label={t('application.columns.valid-until', 'Valid Until')}
        />
      ),
      cell: ({ row }) => <RegistrationValidUntilCell value={row.original.membershipValidUntil} />,
    },
    {
      id: 'email',
      accessorKey: 'email',
      size: 220,
      header: () => <RecordTable.InlineHead icon={IconMail} label={t('email', 'Email')} />,
      cell: ({ row }) => <TextCell value={row.original.email} />,
    },
    {
      id: 'phone',
      accessorKey: 'phone',
      size: 150,
      header: () => <RecordTable.InlineHead icon={IconPhone} label={t('phone', 'Phone')} />,
      cell: ({ row }) => <TextCell value={row.original.phone} />,
    },
  ];

  if (!showOrganizations) return dates;

  return [
    ...dates,
    {
      id: 'profileBundleTitle',
      accessorKey: 'profileBundleTitle',
      size: 175,
      header: () => (
        <RecordTable.InlineHead
          icon={IconPackage}
          label={t('application.columns.bundle-name', 'Bundle Name')}
        />
      ),
      cell: ({ row }) => <TextCell value={row.original.profileBundleTitle} />,
    },
    {
      id: 'profileDomain',
      accessorKey: 'profileDomain',
      size: 195,
      header: () => (
        <RecordTable.InlineHead
          icon={IconWorld}
          label={t('application.profile-domain', 'Domain')}
        />
      ),
      cell: ({ row }) => <TextCell value={row.original.profileDomain} />,
    },
  ];
};

const useMembershipColumn = (): RecordTableColumnDef<ApplicationRow> => {
  const { t } = useTranslation('mto');
  const labels = new Map(Object.entries(useRegistrationTypeLabels()));

  return {
    id: 'membershipTypeId',
    accessorKey: 'membershipTypeId',
    size: 210,
    header: () => (
      <RecordTable.InlineHead icon={IconTag} label={t('registration-type', 'Registration type')} />
    ),
    cell: ({ row }) => (
      <TextCell
        value={labels.get(row.original.membershipTypeId) ?? row.original.membershipTypeId}
      />
    ),
  };
};

const useBusinessNameColumn = (): RecordTableColumnDef<ApplicationRow> => {
  const { t } = useTranslation('mto');

  return {
    id: 'businessName',
    accessorKey: 'businessName',
    size: 220,
    header: () => (
      <RecordTable.InlineHead
        icon={IconBuildingStore}
        label={t('application.columns.brand-name', 'Brand name')}
      />
    ),
    cell: ({ row }) => <TextCell value={row.original.businessName} />,
  };
};

export const useRegistrationColumns = (
  canArchive: boolean,
  open: (id: string) => void,
  showType: boolean,
  showOrganizationFields = true,
): RecordTableColumnDef<ApplicationRow>[] => {
  const { t } = useTranslation('mto');
  const details = useRegistrationDetailColumns(showOrganizationFields);
  const typeColumn = useMembershipColumn();
  const brandColumn = useBusinessNameColumn();

  return [
    {
      id: 'more',
      size: 33,
      header: () => <RecordTable.ColumnSelector />,
      cell: ({ row }) => <RecordActions id={row.original.id} open={open} canArchive={canArchive} />,
    },
    ...(canArchive ? [RecordTable.checkboxColumnOf<ApplicationRow>()] : []),
    {
      id: 'displayName',
      accessorKey: 'displayName',
      size: 280,
      header: () => (
        <RecordTable.InlineHead
          icon={IconBuilding}
          label={
            showOrganizationFields && !showType
              ? t('application.columns.legal-name', 'Legal entity name')
              : t('name', 'Name')
          }
        />
      ),
      cell: ({ row }) => (
        <RecordTableInlineCell>
          <RecordTableInlineCell.Anchor>
            <button
              type="button"
              className="w-full truncate text-left"
              onClick={() => open(row.original.id)}
            >
              {row.original.displayName || t('application.title', 'Membership application')}
            </button>
          </RecordTableInlineCell.Anchor>
        </RecordTableInlineCell>
      ),
    },
    ...(showOrganizationFields ? [brandColumn] : []),
    ...(showType ? [typeColumn] : []),
    {
      id: 'status',
      accessorKey: 'status',
      size: 230,
      header: () => <RecordTable.InlineHead icon={IconProgress} label={t('status', 'Status')} />,
      cell: ({ row }) => (
        <RegistrationStatusCell
          id={row.original.id}
          status={row.original.status}
          staffStatus={row.original.staffStatus}
          canManage={canArchive}
        />
      ),
    },
    {
      id: 'paymentStatus',
      accessorKey: 'paymentStatus',
      size: 165,
      header: () => (
        <RecordTable.InlineHead
          icon={IconCoin}
          label={t('application.columns.payment', 'Payment')}
        />
      ),
      cell: ({ row }) => <RegistrationPaymentCell payment={row.original.paymentStatus} />,
    },
    ...details,
  ];
};
