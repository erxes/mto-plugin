import { memberQueries } from '@erxes/core-contract/client';
import {
  IconBuilding,
  IconCalendar,
  IconCategory,
  IconMail,
  IconPhone,
  IconSitemap,
  IconUser,
} from '@tabler/icons-react';
import {
  MemberInline,
  RecordTable,
  type RecordTableColumnDef,
  RecordTableInlineCell,
  useFormat,
} from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import {
  ContactActions,
  ContactName,
  type RegistrationActions,
} from './ContactRegistrationRow.tsx';
import { type ContactRow, useContactRegistrationColumns } from './registrationColumns.tsx';
import {
  type Contact,
  type ContactType,
  type RegistrationMembershipTypeId,
  useRegistrationTypeLabels,
} from './useContacts.ts';

const AddedCell = ({ contact }: { contact: Contact }) => (
  <RecordTableInlineCell variant="muted">
    {useFormat().dateTime(contact.createdAt)}
  </RecordTableInlineCell>
);

const textCell = (value: string | null) => (
  <RecordTableInlineCell>
    <span className="truncate">{value}</span>
  </RecordTableInlineCell>
);

export const useContactColumns = (
  contactType: ContactType,
  canManage: boolean,
  membershipTypeId: RegistrationMembershipTypeId | undefined,
  registrations: RegistrationActions,
): RecordTableColumnDef<ContactRow>[] => {
  const { t } = useTranslation('mto');
  const details = useContactDetails();
  const icon = contactType === 'company' ? IconBuilding : IconUser;

  const applicationColumns = useContactRegistrationColumns(
    contactType === 'company',
    registrations.canManage,
  );

  const columns: RecordTableColumnDef<ContactRow>[] = [
    {
      id: 'more',
      size: 33,
      header: () => <RecordTable.ColumnSelector />,
      cell: ({ row }) =>
        (canManage || registrations.canView) && (
          <ContactActions
            contact={row.original}
            canManage={canManage}
            registrations={registrations}
          />
        ),
    },
    ...(registrations.showApplicationDetails && registrations.canManage
      ? [RecordTable.checkboxColumnOf<ContactRow>()]
      : []),
    {
      id: 'name',
      size: 240,
      header: () => <RecordTable.InlineHead icon={icon} label={t('name', 'Name')} />,
      cell: ({ row }) => <ContactName contact={row.original} registrations={registrations} />,
    },
    ...(registrations.canView ? applicationColumns : []),
  ];

  if (registrations.showApplicationDetails) return columns;

  return [
    ...columns,
    ...details.filter((column) => !membershipTypeId || column.id !== 'membershipTypeId'),
  ];
};

const useContactDetails = (): RecordTableColumnDef<ContactRow>[] => {
  const { t } = useTranslation('mto');
  const labels = useRegistrationTypeLabels();

  return [
    {
      id: 'membershipTypeId',
      size: 240,
      header: () => (
        <RecordTable.InlineHead
          icon={IconCategory}
          label={t('registration-type', 'Registration type')}
        />
      ),
      cell: ({ row }) => textCell(labels[row.original.membershipTypeId]),
    },
    {
      id: 'email',
      size: 240,
      header: () => <RecordTable.InlineHead icon={IconMail} label={t('email', 'Email')} />,
      cell: ({ row }) => textCell(row.original.email),
    },
    {
      id: 'phone',
      size: 160,
      header: () => <RecordTable.InlineHead icon={IconPhone} label={t('phone', 'Phone')} />,
      cell: ({ row }) => textCell(row.original.phone),
    },
    {
      id: 'branch',
      size: 320,
      header: () => <RecordTable.InlineHead icon={IconSitemap} label={t('branch', 'Branch')} />,
      cell: ({ row }) => textCell(row.original.branchName),
    },
    {
      id: 'createdBy',
      size: 200,
      header: () => <RecordTable.InlineHead icon={IconUser} label={t('added-by', 'Added by')} />,
      cell: ({ row }) => (
        <RecordTableInlineCell>
          {row.original.createdBy === 'website' ? (
            t('website', 'Website')
          ) : (
            <MemberInline memberId={row.original.createdBy} members={memberQueries} />
          )}
        </RecordTableInlineCell>
      ),
    },
    {
      id: 'createdAt',
      size: 200,
      header: () => <RecordTable.InlineHead icon={IconCalendar} label={t('added', 'Added')} />,
      cell: ({ row }) => <AddedCell contact={row.original} />,
    },
  ];
};
