import {
  IconCalendar,
  IconCategory,
  IconEye,
  IconLetterCase,
  IconMapPin,
  IconProgressCheck,
  IconSitemap,
  IconTrash,
} from '@tabler/icons-react';
import {
  Badge,
  DropdownMenu,
  RecordTable,
  RecordTableInlineCell,
  type RecordTableColumnDef,
  useFormat,
  useOpenRecord,
} from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { RecordLinkCell } from '~/components/RecordLinkCell.tsx';
import { ContentRowMenu } from '~/components/ContentRowMenu.tsx';
import {
  canManageEvent,
  EVENT_TYPE,
  type Event,
  useEventAccess,
  useEventLabels,
  useRemoveEvent,
} from './useEvents.ts';

const STATUS_BADGE = {
  draft: 'secondary',
  pending: 'warning',
  published: 'success',
  rejected: 'destructive',
} as const;

const EventText = ({
  event,
  field,
}: {
  event: Event;
  field: 'title' | 'categories' | 'branch' | 'status' | 'visibility' | 'schedule';
}) => {
  const { t, i18n } = useTranslation('mto');
  const { dateTime } = useFormat();
  const labels = useEventLabels();
  const isMn = i18n.language.startsWith('mn');

  if (field === 'title') {
    return (
      <RecordLinkCell contentType={EVENT_TYPE} id={event.id}>
        <span className="truncate">{isMn ? event.titleMn : event.titleEn}</span>
      </RecordLinkCell>
    );
  }

  if (field === 'status') {
    return (
      <RecordTableInlineCell>
        <Badge variant={STATUS_BADGE[event.status]}>{labels.status[event.status]}</Badge>
      </RecordTableInlineCell>
    );
  }

  if (field === 'schedule')
    return (
      <RecordTableInlineCell>
        <span className="truncate">
          {dateTime(event.startDate)} – {dateTime(event.endDate)}
        </span>
      </RecordTableInlineCell>
    );

  if (field === 'branch')
    return (
      <RecordTableInlineCell>
        <span className="truncate">{event.branchName ?? t('mto-event', 'MTO event')}</span>
      </RecordTableInlineCell>
    );

  if (field === 'visibility')
    return (
      <RecordTableInlineCell>
        <span className="truncate">{labels.visibility[event.visibility]}</span>
      </RecordTableInlineCell>
    );

  return (
    <RecordTableInlineCell>
      <span className="truncate">{isMn ? event.categoryNamesMn : event.categoryNamesEn}</span>
    </RecordTableInlineCell>
  );
};

const EventMore = ({ event }: { event: Event }) => {
  const { t } = useTranslation('mto');
  const { open } = useOpenRecord();

  const access = useEventAccess();
  const { remove, isPending } = useRemoveEvent();

  return (
    <ContentRowMenu label={t('event-actions', 'Event actions')}>
      <DropdownMenu.Item onClick={() => open({ contentType: EVENT_TYPE, contentId: event.id })}>
        {t('open-event', 'Open event')}
      </DropdownMenu.Item>
      {canManageEvent(access.data, event) && (
        <DropdownMenu.Item
          variant="destructive"
          disabled={isPending}
          onClick={() => remove(event.id)}
        >
          <IconTrash />
          {t('delete-event', 'Delete event')}
        </DropdownMenu.Item>
      )}
    </ContentRowMenu>
  );
};

export const useEventColumns = (): RecordTableColumnDef<Event>[] => {
  const { t } = useTranslation('mto');

  return [
    {
      id: 'more',
      size: 33,
      header: () => <RecordTable.ColumnSelector />,
      cell: ({ row }) => <EventMore event={row.original} />,
    },
    {
      id: 'title',
      size: 240,
      header: () => <RecordTable.InlineHead label={t('title', 'Title')} icon={IconLetterCase} />,
      cell: ({ row }) => <EventText event={row.original} field="title" />,
    },
    {
      id: 'categories',
      size: 200,
      header: () => (
        <RecordTable.InlineHead label={t('categories', 'Categories')} icon={IconCategory} />
      ),
      cell: ({ row }) => <EventText event={row.original} field="categories" />,
    },
    {
      id: 'branch',
      size: 180,
      header: () => (
        <RecordTable.InlineHead
          label={t('branch-association', 'Branch association')}
          icon={IconSitemap}
        />
      ),
      cell: ({ row }) => <EventText event={row.original} field="branch" />,
    },
    {
      id: 'visibility',
      size: 140,
      header: () => <RecordTable.InlineHead label={t('visibility', 'Visibility')} icon={IconEye} />,
      cell: ({ row }) => <EventText event={row.original} field="visibility" />,
    },
    {
      id: 'location',
      size: 180,
      header: () => <RecordTable.InlineHead label={t('location', 'Location')} icon={IconMapPin} />,
      cell: ({ row }) => (
        <RecordTableInlineCell>
          <span className="truncate">{row.original.location}</span>
        </RecordTableInlineCell>
      ),
    },
    {
      id: 'schedule',
      size: 330,
      header: () => (
        <RecordTable.InlineHead label={t('schedule', 'Schedule')} icon={IconCalendar} />
      ),
      cell: ({ row }) => <EventText event={row.original} field="schedule" />,
    },
    {
      id: 'status',
      size: 140,
      header: () => (
        <RecordTable.InlineHead label={t('status', 'Status')} icon={IconProgressCheck} />
      ),
      cell: ({ row }) => <EventText event={row.original} field="status" />,
    },
  ];
};
