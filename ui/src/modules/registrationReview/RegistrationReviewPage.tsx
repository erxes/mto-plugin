import { IconProgress, IconTag } from '@tabler/icons-react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Filter, ListFilter, PageContainer, ViewBar } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { Navigate, useSearchParams } from 'react-router-dom';
import {
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import { ContentPageHeader } from '~/components/ContentPageHeader.tsx';
import { ListTable } from '~/components/ListTable.tsx';
import { orpc } from '~/orpc.ts';
import { RegistrationBulkArchive } from './RegistrationBulkArchive.tsx';
import { useRegistrationColumns } from './RegistrationColumns.tsx';
import { useRegistrationEditor } from './RegistrationEditor.tsx';
import { RegistrationExport } from './RegistrationExport.tsx';
import { RegistrationOverview } from './RegistrationOverview.tsx';
import {
  canonicalRegistrationQueue,
  REGISTRATION_QUEUES,
  registrationQueuePath,
  useRegistrationQueueFilters,
} from './queueLinks.ts';
import { APPLICATION_TYPE, useStaffStatusLabels } from './types.ts';
import { useRegistrationFields } from './useRegistrationFields.ts';

export { RegistrationOverview };

const RegistrationQueueFilter = ({
  queryKey,
  label,
  value,
  Icon,
}: {
  queryKey: string;
  label: string;
  value: string;
  Icon: typeof IconTag;
}) => (
  <Filter.BarItem queryKey={queryKey}>
    <Filter.BarName>
      <Icon />
      {label}
    </Filter.BarName>
    <span className="flex items-center bg-background px-2">{value}</span>
  </Filter.BarItem>
);

type QueueFilters = ReturnType<typeof useRegistrationQueueFilters>;

const RegistrationTableBar = ({
  id,
  rootTitle,
  title,
  archived,
  totalCount,
  filters,
}: {
  id: string;
  rootTitle: string;
  title: string;
  archived: boolean;
  totalCount: number;
  filters: QueueFilters;
}) => {
  const { t } = useTranslation('mto');
  const { membershipTypeId, staffStatus } = filters;
  const staffStatuses = useStaffStatusLabels();
  const fields = useRegistrationFields(!membershipTypeId);

  return (
    <ViewBar recordType={APPLICATION_TYPE} allLabel={rootTitle}>
      {(membershipTypeId || staffStatus) && (
        <Filter.Bar className="mr-2 hidden sm:flex">
          {membershipTypeId && (
            <RegistrationQueueFilter
              queryKey="membershipTypeId"
              label={t('application.type-filter', 'Type')}
              value={title}
              Icon={IconTag}
            />
          )}
          {staffStatus && (
            <RegistrationQueueFilter
              queryKey="status"
              label={t('status', 'Status')}
              value={staffStatuses[staffStatus]}
              Icon={IconProgress}
            />
          )}
        </Filter.Bar>
      )}
      <ListFilter id={id} recordType={APPLICATION_TYPE} totalCount={totalCount} fields={fields}>
        <RegistrationExport archived={archived} filters={filters} />
      </ListFilter>
    </ViewBar>
  );
};

const RegistrationTable = ({ archived, filters }: { archived: boolean; filters: QueueFilters }) => {
  const { t } = useTranslation('mto');
  const { membershipTypeId, staffStatus } = filters;
  const labels = useRegistrationTypeLabels();
  const { setSelected } = useRegistrationEditor();
  const access = useQuery(orpc.registrations.access.queryOptions({ input: {} }));
  const canManage = !archived && Boolean(access.data?.canManage);

  const columns = useRegistrationColumns(
    canManage,
    setSelected,
    !membershipTypeId,
    !membershipTypeId ||
      REGISTRATION_MEMBERSHIP_TYPE_IDS.company.some((id) => id === membershipTypeId),
  );

  const list = useInfiniteQuery(
    orpc.registrations.list.infiniteOptions({
      input: (cursor: string | undefined) => ({ cursor, archived, ...filters }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    }),
  );

  const rows = list.data?.pages.flatMap((page) => page.items) ?? [];

  const rootTitle = archived
    ? t('application.archived-title', 'Archived applications')
    : t('registrations', 'Registrations');

  const title = membershipTypeId ? labels[membershipTypeId] : rootTitle;

  const listId = archived ? 'archived-applications' : 'membership-applications';
  const id = membershipTypeId ? `${listId}-${membershipTypeId}` : listId;

  return (
    <PageContainer>
      <ContentPageHeader
        items={[
          {
            label: rootTitle,
            to: archived ? `${REGISTRATION_QUEUES}/archived` : REGISTRATION_QUEUES,
          },
          ...(membershipTypeId
            ? [{ label: title, to: registrationQueuePath(membershipTypeId, undefined, archived) }]
            : []),
        ]}
        add={
          canManage
            ? {
                label: t('application.add-registration', 'Add registration'),
                onClick: () => setSelected('new'),
              }
            : undefined
        }
      />
      <RegistrationTableBar
        id={id}
        rootTitle={rootTitle}
        title={title}
        archived={archived}
        totalCount={list.data?.pages[0]?.totalCount ?? 0}
        filters={filters}
      />
      <ListTable
        key={staffStatus ? `${id}-${staffStatus}` : id}
        id={id}
        columns={columns}
        rows={rows}
        loading={list.isPending}
        error={list.error}
        hasNextPage={list.hasNextPage}
        onFetchMore={() => void list.fetchNextPage({ cancelRefetch: false })}
        empty={t('application.empty', 'No applications yet')}
        stickyColumns={['displayName']}
      >
        {canManage && <RegistrationBulkArchive />}
      </ListTable>
    </PageContainer>
  );
};

export const RegistrationReviewPage = ({ archived = false }: { archived?: boolean }) => {
  const [parameters] = useSearchParams();
  const filters = useRegistrationQueueFilters();
  const destination = canonicalRegistrationQueue(parameters, archived);

  if (destination) return <Navigate to={destination} replace />;

  if (
    !archived &&
    !filters.membershipTypeId &&
    !filters.filter &&
    !filters.search &&
    !filters.staffStatus
  )
    return <RegistrationOverview />;

  return <RegistrationTable archived={archived} filters={filters} />;
};
