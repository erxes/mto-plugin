import {
  IconCalendar,
  IconCategory,
  IconDots,
  IconEye,
  IconLetterCase,
  IconLock,
  IconMapPin,
  IconPhoto,
  IconProgressCheck,
  IconSitemap,
  IconTextCaption,
  IconTrash,
} from '@tabler/icons-react';
import {
  Button,
  DropdownMenu,
  PanelField,
  PanelSection,
  readImage,
  Skeleton,
  Spinner,
  type TRecordDraftProps,
  type TRecordSlotProps,
  useFormat,
} from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { APPLICATION_TYPE } from '@/registrationReview/types.ts';
import { RecordLinkCell } from '~/components/RecordLinkCell.tsx';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { EventForm } from './EventForm.tsx';
import { EventReview } from './EventReview.tsx';
import {
  canManageEvent,
  type Event,
  useEvent,
  useEventAccess,
  useEventLabels,
  useRemoveEvent,
} from './useEvents.ts';

export const EventNew = ({ defaults, onCreated, onCancel }: TRecordDraftProps) => {
  const { t } = useTranslation('mto');
  const access = useEventAccess();

  if (access.isPending) return <Spinner area="lg" />;

  return access.data?.canManage ? (
    <EventForm
      onSaved={onCreated}
      onCancel={onCancel}
      access={access.data}
      visibility={defaults.visibility === 'branch_members' ? defaults.visibility : undefined}
    />
  ) : (
    <p role="alert" className="p-3 text-xs text-destructive">
      {access.error?.message ??
        t('manage-permission-required', 'You do not have permission to make this change.')}
    </p>
  );
};

export const EventTitle = ({ contentId }: TRecordSlotProps) => {
  const { i18n } = useTranslation('mto');
  const event = useEvent(contentId);

  if (event.isPending) return <Skeleton className="h-4 w-32" />;
  const title = i18n.language.startsWith('mn') ? event.data?.titleMn : event.data?.titleEn;

  return <span className="truncate">{title ?? event.error?.message}</span>;
};

const EventFields = ({ event }: { event: Event }) => {
  const { t, i18n } = useTranslation('mto');
  const labels = useEventLabels();
  const { dateTime } = useFormat();

  return (
    <>
      <PanelField label={t('title-en', 'Title (English)')} icon={IconLetterCase}>
        {event.titleEn}
      </PanelField>
      <PanelField label={t('title-mn', 'Title (Mongolian)')} icon={IconLetterCase}>
        {event.titleMn}
      </PanelField>
      <PanelField label={t('description-en', 'Description (English)')} icon={IconTextCaption}>
        {event.descriptionEn}
      </PanelField>
      <PanelField label={t('description-mn', 'Description (Mongolian)')} icon={IconTextCaption}>
        {event.descriptionMn}
      </PanelField>
      {event.image && (
        <PanelField label={t('image', 'Image')} icon={IconPhoto}>
          <img
            src={readImage(event.image)}
            alt={t('image', 'Image')}
            className="max-h-20 rounded border object-contain"
          />
        </PanelField>
      )}
      <PanelField label={t('start-date', 'Start date')} icon={IconCalendar}>
        {dateTime(event.startDate)}
      </PanelField>
      <PanelField label={t('end-date', 'End date')} icon={IconCalendar}>
        {dateTime(event.endDate)}
      </PanelField>
      <PanelField label={t('location', 'Location')} icon={IconMapPin}>
        {event.location}
      </PanelField>
      <PanelField label={t('categories', 'Categories')} icon={IconCategory}>
        {i18n.language.startsWith('mn') ? event.categoryNamesMn : event.categoryNamesEn}
      </PanelField>
      <PanelField label={t('branch-association', 'Branch association')} icon={IconSitemap}>
        {event.branchName ?? t('mto-event', 'MTO event')}
      </PanelField>
      <PanelField label={t('visibility', 'Visibility')} icon={IconEye}>
        {labels.visibility[event.visibility]}
      </PanelField>
      {event.visibility === 'branch_members' && (
        <PanelField
          label={t('event-private-branches', 'Visible to branch associations')}
          icon={IconLock}
        >
          {event.privateBranches.map((branch) => branch.name).join(', ')}
        </PanelField>
      )}
      <PanelField label={t('status', 'Status')} icon={IconProgressCheck}>
        {labels.status[event.status]}
      </PanelField>
      <PanelField label={t('active', 'Active')} icon={IconProgressCheck}>
        {event.isActive ? t('active', 'Active') : t('inactive', 'Inactive')}
      </PanelField>
    </>
  );
};

const EventCollaborators = ({ event }: { event: Event }) => {
  const { t } = useTranslation('mto');
  const canOpen = useMtoCan()('registration.view');

  return (
    <PanelSection title={t('event-collaborating-members', 'Collaborating members')}>
      {event.collaboratingMembers.length ? (
        <div className="flex flex-col">
          {event.collaboratingMembers.map((member) =>
            canOpen ? (
              <RecordLinkCell key={member.id} contentType={APPLICATION_TYPE} id={member.id}>
                {member.name || t('application.title', 'Membership application')}
              </RecordLinkCell>
            ) : (
              <span key={member.id} className="px-2 text-sm">
                {member.name}
              </span>
            ),
          )}
        </div>
      ) : (
        <p className="px-2 text-sm text-muted-foreground">
          {t('event-no-collaborating-members', 'No member collaborates on this event yet.')}
        </p>
      )}
    </PanelSection>
  );
};

export const EventDetail = ({ contentId }: TRecordSlotProps) => {
  const { t } = useTranslation('mto');
  const event = useEvent(contentId);
  const access = useEventAccess();
  const [revision, setRevision] = useState(0);
  const reset = () => setRevision((value) => value + 1);

  if (event.isPending) return <Spinner area="lg" />;

  if (event.isError)
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {event.error.message}
      </p>
    );

  const row = event.data;
  const canManage = canManageEvent(access.data, row);

  return (
    <>
      {row.visibility === 'branch_members' && <EventCollaborators event={row} />}
      <PanelSection title={t('event', 'Event')}>
        {access.data && canManage ? (
          <EventForm
            key={`${row.id}:${revision}`}
            event={row}
            access={access.data}
            onCancel={reset}
            onSaved={reset}
          />
        ) : (
          <EventFields event={row} />
        )}
      </PanelSection>
      <EventReview
        key={row.id}
        event={row}
        canManage={canManage}
        canReview={access.data?.canReview ?? false}
      />
    </>
  );
};

export const EventActions = ({ contentId }: TRecordSlotProps) => {
  const { t } = useTranslation('mto');
  const access = useEventAccess();
  const event = useEvent(contentId);
  const { remove, isPending } = useRemoveEvent();

  if (!event.data || !canManageEvent(access.data, event.data)) return null;

  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('event-actions', 'Event actions')}
          >
            <IconDots />
          </Button>
        }
      />
      <DropdownMenu.Content align="end">
        <DropdownMenu.Item disabled={isPending} onClick={() => remove(contentId)}>
          <IconTrash />
          {t('delete-event', 'Delete event')}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
  );
};
