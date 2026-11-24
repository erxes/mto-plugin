import { memberQueries } from '@erxes/core-contract/client';
import { useQuery } from '@tanstack/react-query';
import { IconBuilding, IconCategory, IconSitemap, IconUser, IconUsers } from '@tabler/icons-react';
import { ListFilter, PageContainer, type TListFilterField, useOpenRecord, ViewBar } from 'erxes-ui';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { useBranchOptions } from '@/branches/useBranches.ts';
import { RegistrationBulkArchive } from '@/registrationReview/RegistrationBulkArchive.tsx';
import { useRegistrationEditor } from '@/registrationReview/RegistrationEditor.tsx';
import { ContactRegistrationExport } from '@/registrationReview/RegistrationExport.tsx';
import { ContentPageHeader } from '~/components/ContentPageHeader.tsx';
import { ListTable } from '~/components/ListTable.tsx';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { orpc } from '~/orpc.ts';
import { useContactColumns } from './contactColumns.tsx';
import { type ContactRow, useContactRegistrationFilters } from './registrationColumns.tsx';
import {
  type ContactListItem,
  CONTACT_LIST_PATHS,
  CONTACT_RECORD_TYPES,
  type ContactType,
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  REGISTRATION_TYPE_ICONS,
  type RegistrationMembershipTypeId,
  useContacts,
  useContactText,
  useRegistrationTypeLabels,
} from './useContacts.ts';

const useFields = (
  contactType: ContactType,
  membershipTypeId: RegistrationMembershipTypeId | undefined,
  canViewRegistration: boolean,
) => {
  const { t } = useTranslation('mto');
  const labels = useRegistrationTypeLabels();
  const branches = useBranchOptions();
  const can = useMtoCan();
  const registrationFields = useContactRegistrationFilters();

  const type: TListFilterField = {
    path: 'subject.membershipTypeId',
    label: t('registration-type', 'Registration type'),
    type: 'select',
    icon: IconCategory,
    options: REGISTRATION_MEMBERSHIP_TYPE_IDS[contactType].map((value) => ({
      value,
      label: labels[value],
    })),
  };

  const branch: TListFilterField = {
    path: 'subject.branchId',
    label: t('branch', 'Branch'),
    type: 'select',
    icon: IconSitemap,
    options: branches,
  };

  const fields: TListFilterField[] = [
    { path: 'subject.name', label: t('name', 'Name'), type: 'text', icon: IconUser },
    ...(membershipTypeId ? [] : [type]),
    ...(canViewRegistration ? registrationFields : []),
    ...(can('branch.view') ? [branch] : []),
    { path: 'subject.createdBy', label: t('added-by', 'Added by'), type: 'member', icon: IconUser },
  ];

  return fields;
};

interface ContactsProps {
  contactType: ContactType;
  membershipTypeId?: RegistrationMembershipTypeId;
}

const ContactsHeader = ({ contactType, membershipTypeId }: ContactsProps) => {
  const { t } = useTranslation('mto');
  const { openNew } = useOpenRecord();
  const { setSelected } = useRegistrationEditor();
  const can = useMtoCan();
  const canRegister = can('registration.view') && can('registration.manage');
  const words = useContactText(contactType);
  const labels = useRegistrationTypeLabels();
  const icon = contactType === 'company' ? IconBuilding : IconUsers;
  const to = CONTACT_LIST_PATHS[contactType];

  const items: ComponentProps<typeof ContentPageHeader>['items'] = [
    { label: words.title, to, icon },
  ];

  if (membershipTypeId) {
    items.push({
      label: labels[membershipTypeId],
      to: `${to}/${membershipTypeId}`,
      icon: REGISTRATION_TYPE_ICONS[membershipTypeId],
    });
  }

  const add = canRegister
    ? {
        label: t('application.add-registration', 'Add registration'),
        onClick: () => setSelected('new'),
      }
    : can(`${contactType}.manage`)
      ? {
          label: words.add,
          onClick: () => openNew(CONTACT_RECORD_TYPES[contactType], { membershipTypeId }),
        }
      : undefined;

  return <ContentPageHeader items={items} add={add} />;
};

const registrationIdsByContact = (rows: ContactRow[]) =>
  new Map(
    rows.flatMap(({ id, applicationId, applicationStatus }) =>
      applicationId && applicationStatus !== 'archived' ? [[id, applicationId]] : [],
    ),
  );

export const ContactsPage = ({ contactType, membershipTypeId }: ContactsProps) => {
  const words = useContactText(contactType);
  const labels = useRegistrationTypeLabels();
  const { setSelected } = useRegistrationEditor();
  const can = useMtoCan();
  const canView = can('registration.view');
  const showApplicationDetails = canView && membershipTypeId !== undefined;
  const access = useQuery(orpc.registrations.access.queryOptions({ input: {}, enabled: canView }));

  const registrations = {
    canView,
    canManage: canView && Boolean(access.data?.canManage),
    showApplicationDetails,
    open: (contact: ContactListItem) => {
      if (contact.applicationId) setSelected(contact.applicationId);
      else setSelected('new', contact.contactId);
    },
  };

  const columns = useContactColumns(
    contactType,
    can(`${contactType}.manage`),
    membershipTypeId,
    registrations,
  );

  const fields = useFields(contactType, membershipTypeId, canView);

  const { data, isPending, error, hasNextPage, fetchNextPage } = useContacts(
    contactType,
    membershipTypeId,
  );

  const rows =
    data?.pages.flatMap((page) => page.items.map((row) => ({ ...row, id: row.contactId }))) ?? [];

  const recordType = CONTACT_RECORD_TYPES[contactType];

  const id = membershipTypeId ?? contactType;
  const tableId = showApplicationDetails ? `registrations-${id}` : id;
  const selectable = showApplicationDetails && registrations.canManage;

  return (
    <PageContainer>
      <ContactsHeader contactType={contactType} membershipTypeId={membershipTypeId} />
      <ViewBar
        recordType={recordType}
        allLabel={membershipTypeId ? labels[membershipTypeId] : words.all}
      >
        <ListFilter
          id={`mto-${id}`}
          recordType={recordType}
          fields={fields}
          members={memberQueries}
          totalCount={data?.pages[0]?.totalCount}
        >
          {canView && (
            <ContactRegistrationExport
              contactType={contactType}
              membershipTypeId={membershipTypeId}
            />
          )}
        </ListFilter>
      </ViewBar>
      <ListTable
        key={tableId}
        id={tableId}
        columns={columns}
        rows={rows}
        loading={isPending}
        error={error}
        hasNextPage={hasNextPage}
        onFetchMore={() => void fetchNextPage({ cancelRefetch: false })}
        empty={words.empty}
        stickyColumns={selectable ? ['more', 'checkbox', 'name'] : ['more', 'name']}
      >
        {selectable && <RegistrationBulkArchive applicationIds={registrationIdsByContact(rows)} />}
      </ListTable>
    </PageContainer>
  );
};
