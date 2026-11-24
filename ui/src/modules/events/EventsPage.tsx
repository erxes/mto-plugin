import {
  IconCalendar,
  IconCalendarEvent,
  IconCategory,
  IconEye,
  IconLetterCase,
  IconMapPin,
  IconProgressCheck,
  IconSitemap,
} from '@tabler/icons-react';
import {
  ListFilter,
  PageContainer,
  type TListFilterField,
  useListFilterParams,
  useOpenRecord,
  ViewBar,
} from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { useBranchOptions } from '@/branches/useBranches.ts';
import { categoryLabel, useCategoryOptions } from '@/categories/useCategories.ts';
import { ContentPageHeader } from '~/components/ContentPageHeader.tsx';
import { ListTable } from '~/components/ListTable.tsx';
import { useEventColumns } from './EventColumns.tsx';
import {
  EVENT_TYPE,
  type EventAccess,
  useEventAccess,
  useEventLabels,
  useEvents,
} from './useEvents.ts';

const useFilterFields = (access?: EventAccess): TListFilterField[] => {
  const { t, i18n } = useTranslation('mto');
  const labels = useEventLabels();
  const { data: categories } = useCategoryOptions();
  const allBranches = useBranchOptions();

  const branches = access?.canViewAll
    ? allBranches
    : (access?.managedBranches ?? []).map(({ id, name }) => ({ value: id, label: name }));

  return [
    {
      path: 'subject.titleEn',
      label: t('title-en', 'Title (English)'),
      type: 'text',
      icon: IconLetterCase,
    },
    {
      path: 'subject.titleMn',
      label: t('title-mn', 'Title (Mongolian)'),
      type: 'text',
      icon: IconLetterCase,
    },
    {
      path: 'subject.status',
      label: t('status', 'Status'),
      type: 'select',
      icon: IconProgressCheck,
      options: Object.entries(labels.status).map(([value, label]) => ({ value, label })),
    },
    {
      path: 'subject.isActive',
      label: t('active', 'Active'),
      type: 'boolean',
      icon: IconProgressCheck,
    },
    {
      path: 'subject.categoryIds',
      label: t('categories', 'Categories'),
      type: 'select',
      icon: IconCategory,
      options: (categories ?? []).map((item) => ({
        value: item.id,
        label: categoryLabel(item, i18n.language.startsWith('mn')),
      })),
    },
    {
      path: 'subject.branchAssociationId',
      label: t('branch-association', 'Branch association'),
      type: 'select',
      icon: IconSitemap,
      options: branches,
    },
    {
      path: 'subject.ownership',
      label: t('event-ownership', 'Ownership'),
      type: 'select',
      icon: IconSitemap,
      options: [
        { value: 'mto', label: t('mto-event', 'MTO event') },
        { value: 'branch', label: t('branch-event', 'Branch association event') },
      ],
    },
    {
      path: 'subject.visibility',
      label: t('visibility', 'Visibility'),
      type: 'select',
      icon: IconEye,
      options: Object.entries(labels.visibility).map(([value, label]) => ({ value, label })),
    },
    {
      path: 'subject.startDate',
      label: t('start-date', 'Start date'),
      type: 'date',
      icon: IconCalendar,
    },
    { path: 'subject.location', label: t('location', 'Location'), type: 'text', icon: IconMapPin },
  ];
};

export const EventsPage = () => {
  const { t } = useTranslation('mto');
  const { openNew } = useOpenRecord();
  const access = useEventAccess();
  const filters = useListFilterParams();
  const { data, isPending, error, hasNextPage, fetchNextPage } = useEvents(filters);
  const rows = data?.pages.flatMap((page) => page.items) ?? [];
  const columns = useEventColumns();
  const fields = useFilterFields(access.data);

  return (
    <PageContainer>
      <ContentPageHeader
        items={[{ to: '/mto/events', label: t('events', 'Events'), icon: IconCalendarEvent }]}
        add={
          access.data?.canManage
            ? { label: t('add-event', 'Add event'), onClick: () => openNew(EVENT_TYPE) }
            : undefined
        }
      />
      <ViewBar recordType={EVENT_TYPE} allLabel={t('all-events', 'All events')}>
        <ListFilter
          id="mto-events"
          recordType={EVENT_TYPE}
          fields={fields}
          totalCount={data?.pages[0]?.totalCount}
        />
      </ViewBar>
      <ListTable
        id="events"
        columns={columns}
        rows={rows}
        stickyColumns={['more', 'title']}
        error={error}
        loading={isPending}
        hasNextPage={hasNextPage}
        onFetchMore={() => void fetchNextPage({ cancelRefetch: false })}
        empty={t('no-events', 'No events yet')}
      />
    </PageContainer>
  );
};
