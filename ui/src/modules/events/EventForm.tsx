import { IconCategory, IconPhoto } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PanelFormLayout, PanelFormRow, textOf, type TRecordDraftProps } from 'erxes-ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CategoryPicker } from '@/categories/CategoryPicker.tsx';
import { LogoField, useLogoUpload } from '~/components/LogoField.tsx';
import { orpc } from '~/orpc.ts';
import {
  EventPublicationFields,
  EventScheduleFields,
  EventTextFields,
  localDateTime,
  NO_BRANCH,
} from './EventFormFields.tsx';
import type { Event, EventAccess } from './useEvents.ts';

const submittedStatus = (status: FormDataEntryValue | null): Event['status'] | undefined =>
  status === 'draft' || status === 'pending' || status === 'published' || status === 'rejected'
    ? status
    : undefined;

const submittedVisibility = (visibility: FormDataEntryValue | null): Event['visibility'] =>
  visibility === 'all_members' || visibility === 'branch_members' ? visibility : 'public';

type EventFormProps = {
  event?: Event;
  visibility?: Event['visibility'];
  access: EventAccess;
  onSaved: TRecordDraftProps['onCreated'];
  onCancel: TRecordDraftProps['onCancel'];
};

const fieldsFromForm = (data: FormData, event?: Event) => {
  const text = (key: string) => textOf(data.get(key)).trim();
  const start = text('startDate');
  const end = text('endDate');

  const startDate =
    event && start === localDateTime(event.startDate) ? event.startDate : new Date(start);

  const endDate = event && end === localDateTime(event.endDate) ? event.endDate : new Date(end);
  const branch = text('branchAssociationId') || event?.branchAssociationId;
  const branchAssociationId = branch && branch !== NO_BRANCH ? branch : null;
  const status = submittedStatus(data.get('status'));
  const visibility = submittedVisibility(data.get('visibility'));

  return {
    titleEn: text('titleEn'),
    titleMn: text('titleMn'),
    descriptionEn: text('descriptionEn'),
    descriptionMn: text('descriptionMn'),
    location: text('location'),
    startDate,
    endDate,
    branchAssociationId,
    status: status === event?.status ? undefined : status,
    visibility,
  };
};

const useEventForm = (event: Event | undefined, onSaved: EventFormProps['onSaved']) => {
  const queryClient = useQueryClient();
  const [categoryIds, setCategoryIds] = useState(event?.categoryIds ?? []);

  const [branchIds, setBranchIds] = useState(
    () => event?.privateBranches.map(({ id }) => id) ?? [],
  );

  const [isActive, setIsActive] = useState(event?.isActive ?? true);

  const [invalidField, setInvalidField] = useState<'categories' | 'date' | 'branches' | null>(null);

  const image = useLogoUpload(event?.image);

  const saved = (row: Event) => {
    queryClient.setQueryData(orpc.events.get.queryKey({ input: { id: row.id } }), row);
    void queryClient.invalidateQueries({ queryKey: orpc.events.key() });
    onSaved(row.id);
  };

  const create = useMutation(orpc.events.create.mutationOptions({ onSuccess: saved }));
  const update = useMutation(orpc.events.update.mutationOptions({ onSuccess: saved }));
  const { error, isPending } = event ? update : create;

  const save = (data: FormData) => {
    if (isPending || image.uploading) return;

    const fields = fieldsFromForm(data, event);

    if (!categoryIds.length) return setInvalidField('categories');

    if (fields.endDate < fields.startDate) return setInvalidField('date');

    const branchEvent = fields.visibility === 'branch_members';

    if (branchEvent && !branchIds.length) return setInvalidField('branches');

    setInvalidField(null);

    const payload = {
      ...fields,
      categoryIds,
      branchIds: branchEvent ? branchIds : undefined,
      isActive,
      image: image.value,
    };

    if (event) update.mutate({ id: event.id, ...payload });
    else create.mutate(payload);
  };

  return {
    save,
    categoryIds,
    setCategoryIds,
    branchIds,
    setBranchIds,
    isActive,
    setIsActive,
    invalidField,
    image,
    error,
    isPending,
  };
};

export const EventForm = ({ event, visibility, access, onSaved, onCancel }: EventFormProps) => {
  const { t } = useTranslation('mto');
  const id = useId();

  const {
    save,
    categoryIds,
    setCategoryIds,
    branchIds,
    setBranchIds,
    isActive,
    setIsActive,
    invalidField,
    image,
    error,
    isPending,
  } = useEventForm(event, onSaved);

  return (
    <form
      onSubmit={(submission) => {
        submission.preventDefault();
        save(new FormData(submission.currentTarget));
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <PanelFormLayout
        onCancel={onCancel}
        saving={isPending || image.uploading}
        saveLabel={t('save', 'Save')}
      >
        <EventTextFields event={event} />
        <LogoField label={t('image', 'Image')} icon={IconPhoto} image={image} />
        <EventScheduleFields
          event={event}
          dateError={
            invalidField === 'date'
              ? t('event-date-order', 'End date must be on or after the start date')
              : undefined
          }
        />
        <PanelFormRow
          label={t('categories', 'Categories')}
          htmlFor={id}
          icon={IconCategory}
          required
          error={
            invalidField === 'categories'
              ? t('choose-event-category', 'Select at least one category')
              : undefined
          }
        >
          <CategoryPicker id={id} value={categoryIds} onChange={setCategoryIds} multiple />
        </PanelFormRow>
        <EventPublicationFields
          event={event}
          visibility={visibility}
          access={access}
          active={isActive}
          setActive={setIsActive}
          branchIds={branchIds}
          setBranchIds={setBranchIds}
          branchesError={
            invalidField === 'branches'
              ? t('event-private-branches-required', 'Select at least one branch association')
              : undefined
          }
        />
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error.message}
          </p>
        )}
      </PanelFormLayout>
    </form>
  );
};
