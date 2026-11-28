import {
  IconCalendar,
  IconCategory,
  IconCheck,
  IconEye,
  IconLetterCase,
  IconMapPin,
  IconProgressCheck,
  IconSitemap,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Badge,
  Command,
  DropdownMenu,
  PopoverScoped,
  RecordTable,
  RecordTableInlineCell,
  type RecordTableColumnDef,
  toast,
  useFormat,
  useOpenRecord,
} from 'erxes-ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RecordLinkCell } from '~/components/RecordLinkCell.tsx';
import { ContentRowMenu } from '~/components/ContentRowMenu.tsx';
import { orpc } from '~/orpc.ts';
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
  field: 'title' | 'categories' | 'branch' | 'visibility' | 'schedule';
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

type EventStatusChange = { status?: Event['status']; isActive?: boolean };

const EventStatusOptions = ({
  event,
  statuses,
  onChange,
}: {
  event: Event;
  statuses: Event['status'][];
  onChange: (change: EventStatusChange) => void;
}) => {
  const { t } = useTranslation('mto');
  const labels = useEventLabels();

  return (
    <Command shouldFilter={false}>
      <Command.List>
        {statuses.length > 0 && (
          <>
            <Command.Group heading={t('status', 'Status')}>
              {statuses.map((status) => (
                <Command.Item
                  key={status}
                  value={`status-${status}`}
                  disabled={status === event.status}
                  onSelect={() => onChange({ status })}
                >
                  <span>{labels.status[status]}</span>
                  {status === event.status && (
                    <IconCheck className="ml-auto size-4" aria-hidden="true" />
                  )}
                </Command.Item>
              ))}
            </Command.Group>
            <Command.Separator />
          </>
        )}
        <Command.Group heading={t('active', 'Active')}>
          {[true, false].map((isActive) => (
            <Command.Item
              key={String(isActive)}
              value={`active-${isActive}`}
              disabled={isActive === event.isActive}
              onSelect={() => onChange({ isActive })}
            >
              <span>{isActive ? t('active', 'Active') : t('inactive', 'Inactive')}</span>
              {isActive === event.isActive && (
                <IconCheck className="ml-auto size-4" aria-hidden="true" />
              )}
            </Command.Item>
          ))}
        </Command.Group>
      </Command.List>
    </Command>
  );
};

const EventStatusCell = ({ event }: { event: Event }) => {
  const { t } = useTranslation('mto');
  const labels = useEventLabels();
  const access = useEventAccess();
  const queryClient = useQueryClient();
  const badgeId = useId();
  const [open, setOpen] = useState(false);

  const update = useMutation(
    orpc.events.update.mutationOptions({
      onSuccess: (row) => {
        queryClient.setQueryData(orpc.events.get.queryKey({ input: { id: row.id } }), row);

        return queryClient.invalidateQueries({ queryKey: orpc.events.key() });
      },
      onError: (error) =>
        toast({
          title: t('event-change-failed', 'Could not update the event'),
          description: error.message,
          variant: 'destructive',
        }),
    }),
  );

  const badges = (
    <>
      <Badge id={badgeId} variant={STATUS_BADGE[event.status]}>
        {labels.status[event.status]}
      </Badge>
      <Badge variant={event.isActive ? 'success' : 'secondary'}>
        {event.isActive ? t('active', 'Active') : t('inactive', 'Inactive')}
      </Badge>
    </>
  );

  if (!canManageEvent(access.data, event))
    return <RecordTableInlineCell>{badges}</RecordTableInlineCell>;

  const change = (fields: EventStatusChange) => {
    setOpen(false);
    update.mutate({ id: event.id, ...fields });
  };

  return (
    <PopoverScoped scope={`mto.event.status.${event.id}`} open={open} onOpenChange={setOpen}>
      <RecordTableInlineCell.Trigger
        aria-label={t('status', 'Status')}
        aria-labelledby={undefined}
        aria-describedby={badgeId}
        disabled={update.isPending}
      >
        {badges}
      </RecordTableInlineCell.Trigger>
      <RecordTableInlineCell.Content>
        <EventStatusOptions
          event={event}
          statuses={access.data?.canReview ? ['draft', 'published'] : []}
          onChange={change}
        />
      </RecordTableInlineCell.Content>
    </PopoverScoped>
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

export const useEventColumns = (canManage: boolean): RecordTableColumnDef<Event>[] => {
  const { t } = useTranslation('mto');

  return [
    {
      id: 'more',
      size: 33,
      header: () => <RecordTable.ColumnSelector />,
      cell: ({ row }) => <EventMore event={row.original} />,
    },
    ...(canManage ? [RecordTable.checkboxColumnOf<Event>()] : []),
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
      size: 200,
      header: () => (
        <RecordTable.InlineHead label={t('status', 'Status')} icon={IconProgressCheck} />
      ),
      cell: ({ row }) => <EventStatusCell event={row.original} />,
    },
  ];
};
