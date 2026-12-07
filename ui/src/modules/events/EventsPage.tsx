import {
  IconCalendar,
  IconCalendarEvent,
  IconCategory,
  IconEye,
  IconLetterCase,
  IconLock,
  IconMapPin,
  IconProgressCheck,
  IconSitemap,
} from '@tabler/icons-react';
import { PageContainer, type TListFilterField, useListFilterParams, useOpenRecord } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { useBranchOptions } from '@/branches/useBranches.ts';
import { categoryLabel, useCategoryOptions } from '@/categories/useCategories.ts';
import { ContentPageHeader } from '~/components/ContentPageHeader.tsx';
import { ListFilterBar } from '~/components/ListFilterBar.tsx';
import { ListTable } from '~/components/ListTable.tsx';
import { useEventColumns } from './EventColumns.tsx';
import { EventCommandBar } from './EventCommandBar.tsx';
import {
  EVENT_TYPE,
  type Event,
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
      options: Object.entries(labels.visibility)
        .filter(([value]) => value !== 'branch_members')
        .map(([value, label]) => ({ value, label })),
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

export const EventsPage = ({ visibility }: { visibility?: Event['visibility'] }) => {
  const { t } = useTranslation('mto');
  const { openNew } = useOpenRecord();
  const access = useEventAccess();
  const filters = useListFilterParams();
  const { data, isPending, error, hasNextPage, fetchNextPage } = useEvents(filters, visibility);
  const rows = data?.pages.flatMap((page) => page.items) ?? [];
  const canManage = Boolean(access.data?.canManage);
  const columns = useEventColumns(canManage);

  const fields = useFilterFields(access.data).filter(
    ({ path }) => !visibility || path !== 'subject.visibility',
  );

  const list = visibility
    ? { id: 'private-events', label: t('private-events', 'Private events'), icon: IconLock }
    : { id: 'events', label: t('events', 'Events'), icon: IconCalendarEvent };

  return (
    <PageContainer>
      <ContentPageHeader
        items={[{ to: `/mto/${list.id}`, label: list.label, icon: list.icon }]}
        add={
          canManage && (access.data?.canManageAll || visibility === 'branch_members')
            ? {
                label: t('add-event', 'Add event'),
                onClick: () => openNew(EVENT_TYPE, { visibility }),
              }
            : undefined
        }
      />
      <ListFilterBar
        id={`mto-${list.id}`}
        fields={fields}
        totalCount={data?.pages[0]?.totalCount}
      />
      <ListTable
        id={list.id}
        columns={columns}
        rows={rows}
        stickyColumns={canManage ? ['more', 'checkbox', 'title'] : ['more', 'title']}
        error={error}
        loading={isPending}
        hasNextPage={hasNextPage}
        onFetchMore={() => void fetchNextPage({ cancelRefetch: false })}
        empty={t('no-events', 'No events yet')}
      >
        {canManage && <EventCommandBar />}
      </ListTable>
    </PageContainer>
  );
};

export const PrivateEventsPage = () => <EventsPage visibility="branch_members" />;
