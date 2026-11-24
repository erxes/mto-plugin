import {
  IconCalendar,
  IconEye,
  IconLetterCase,
  IconMapPin,
  IconProgressCheck,
  IconSitemap,
  IconTextCaption,
} from '@tabler/icons-react';
import { Input, PanelFormRow, Select, Switch, Textarea, toIsoDay } from 'erxes-ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBranchOptions } from '@/branches/useBranches.ts';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { type Event, type EventAccess, useEventLabels } from './useEvents.ts';

export const NO_BRANCH = '_none';

export const localDateTime = (date: Date | undefined) =>
  date
    ? `${toIsoDay(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
    : '';

const EventBranchField = ({ event, access }: { event?: Event; access: EventAccess }) => {
  const { t } = useTranslation('mto');
  const allBranches = useBranchOptions();

  const branches = access.canManageAll
    ? allBranches
    : access.managedBranches.map(({ id, name }) => ({ value: id, label: name }));

  const id = useId();
  const canViewBranches = useMtoCan()('branch.view');
  const canPickBranch = !access.canManageAll || canViewBranches;

  const currentBranch =
    event?.branchAssociationId &&
    !branches.some((branch) => branch.value === event.branchAssociationId)
      ? [{ value: event.branchAssociationId, label: event.branchName ?? '' }]
      : [];

  return (
    <PanelFormRow
      label={t('branch-association', 'Branch association')}
      htmlFor={canPickBranch ? `${id}-branch` : undefined}
      icon={IconSitemap}
    >
      {canPickBranch ? (
        <Select
          name="branchAssociationId"
          defaultValue={
            event?.branchAssociationId ??
            (access.canManageAll ? NO_BRANCH : branches.length === 1 ? branches[0]?.value : '')
          }
          required={!access.canManageAll}
        >
          <Select.Trigger id={`${id}-branch`} variant="bordered">
            <Select.Value />
          </Select.Trigger>
          <Select.Content>
            {access.canManageAll && (
              <Select.Item value={NO_BRANCH}>{t('mto-event', 'MTO event')}</Select.Item>
            )}
            {[...currentBranch, ...branches].map(({ value, label }) => (
              <Select.Item key={value} value={value}>
                {label}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
      ) : (
        <span>{event?.branchName ?? t('mto-event', 'MTO event')}</span>
      )}
    </PanelFormRow>
  );
};

export const EventTextFields = ({ event }: { event?: Event }) => {
  const { t } = useTranslation('mto');
  const id = useId();

  return (
    <>
      <PanelFormRow
        label={t('title-en', 'Title (English)')}
        htmlFor={`${id}-titleEn`}
        icon={IconLetterCase}
        required
      >
        <Input
          id={`${id}-titleEn`}
          name="titleEn"
          defaultValue={event?.titleEn}
          variant="bordered"
          maxLength={200}
          pattern=".*\S.*"
          required
        />
      </PanelFormRow>
      <PanelFormRow
        label={t('title-mn', 'Title (Mongolian)')}
        htmlFor={`${id}-titleMn`}
        icon={IconLetterCase}
        required
      >
        <Input
          id={`${id}-titleMn`}
          name="titleMn"
          defaultValue={event?.titleMn}
          variant="bordered"
          maxLength={200}
          pattern=".*\S.*"
          required
        />
      </PanelFormRow>
      <PanelFormRow
        label={t('description-en', 'Description (English)')}
        htmlFor={`${id}-descriptionEn`}
        icon={IconTextCaption}
      >
        <Textarea
          id={`${id}-descriptionEn`}
          name="descriptionEn"
          defaultValue={event?.descriptionEn}
          maxLength={20000}
        />
      </PanelFormRow>
      <PanelFormRow
        label={t('description-mn', 'Description (Mongolian)')}
        htmlFor={`${id}-descriptionMn`}
        icon={IconTextCaption}
      >
        <Textarea
          id={`${id}-descriptionMn`}
          name="descriptionMn"
          defaultValue={event?.descriptionMn}
          maxLength={20000}
        />
      </PanelFormRow>
    </>
  );
};

export const EventScheduleFields = ({
  event,
  dateError,
}: {
  event?: Event;
  dateError?: string;
}) => {
  const { t } = useTranslation('mto');
  const id = useId();

  return (
    <>
      <PanelFormRow
        label={t('start-date', 'Start date')}
        htmlFor={`${id}-start`}
        icon={IconCalendar}
        required
      >
        <Input
          id={`${id}-start`}
          name="startDate"
          type="datetime-local"
          defaultValue={localDateTime(event?.startDate)}
          variant="bordered"
          required
        />
      </PanelFormRow>
      <PanelFormRow
        label={t('end-date', 'End date')}
        htmlFor={`${id}-end`}
        icon={IconCalendar}
        required
        error={dateError}
      >
        <Input
          id={`${id}-end`}
          name="endDate"
          type="datetime-local"
          defaultValue={localDateTime(event?.endDate)}
          variant="bordered"
          required
        />
      </PanelFormRow>
      <PanelFormRow label={t('location', 'Location')} htmlFor={`${id}-location`} icon={IconMapPin}>
        <Input
          id={`${id}-location`}
          name="location"
          defaultValue={event?.location}
          maxLength={500}
          variant="bordered"
        />
      </PanelFormRow>
    </>
  );
};

export const EventPublicationFields = ({
  event,
  access,
  active,
  setActive,
  visibilityError,
}: {
  event?: Event;
  access: EventAccess;
  active: boolean;
  setActive: (value: boolean) => void;
  visibilityError?: string;
}) => {
  const { t } = useTranslation('mto');
  const labels = useEventLabels();
  const { canReview } = access;
  const id = useId();
  const [selectedStatus, setSelectedStatus] = useState<Event['status']>();
  const status = selectedStatus ?? event?.status ?? (canReview ? 'draft' : 'pending');

  return (
    <>
      <EventBranchField event={event} access={access} />
      <PanelFormRow
        label={t('visibility', 'Visibility')}
        htmlFor={`${id}-visibility`}
        icon={IconEye}
        error={visibilityError}
      >
        <Select name="visibility" defaultValue={event?.visibility ?? 'public'}>
          <Select.Trigger id={`${id}-visibility`} variant="bordered">
            <Select.Value />
          </Select.Trigger>
          <Select.Content>
            {Object.entries(labels.visibility).map(([key, label]) => (
              <Select.Item key={key} value={key}>
                {label}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
      </PanelFormRow>
      <PanelFormRow label={t('status', 'Status')} htmlFor={`${id}-status`} icon={IconProgressCheck}>
        <Select name="status" value={status} onValueChange={setSelectedStatus}>
          <Select.Trigger id={`${id}-status`} variant="bordered">
            <Select.Value />
          </Select.Trigger>
          <Select.Content>
            <Select.Item value="draft">{labels.status.draft}</Select.Item>
            <Select.Item value="pending">{labels.status.pending}</Select.Item>
            {(canReview || event?.status === 'published') && (
              <Select.Item value="published" disabled={!canReview}>
                {labels.status.published}
              </Select.Item>
            )}
            {event?.status === 'rejected' && (
              <Select.Item value="rejected" disabled>
                {labels.status.rejected}
              </Select.Item>
            )}
          </Select.Content>
        </Select>
      </PanelFormRow>
      <PanelFormRow label={t('active', 'Active')} htmlFor={`${id}-active`} icon={IconProgressCheck}>
        <Switch id={`${id}-active`} checked={active} onCheckedChange={setActive} />
      </PanelFormRow>
    </>
  );
};
