import { IconCalendar, IconHash, IconWorld } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Input,
  PanelField,
  PanelFormLayout,
  PanelFormRow,
  PanelSection,
  Select,
  Skeleton,
  Spinner,
  type TRecordDraftProps,
  type TRecordSlotProps,
  useFormat,
} from 'erxes-ui';
import { useId } from 'react';
import { Controller, useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { orpc } from '~/orpc.ts';
import { type TouristArrival, useRefreshTouristStatistics } from './records.ts';

const useArrival = (id: string) =>
  useQuery(orpc.touristStatistics.getArrival.queryOptions({ input: { id } }));

type ArrivalFields = Pick<TouristArrival, 'date' | 'countryId' | 'count'>;

const CountrySelect = ({
  id,
  value,
  onValueChange,
  arrival,
}: {
  id: string;
  value: string;
  onValueChange: (value: string) => void;
  arrival?: TouristArrival;
}) => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });

  const { data, isPending, error } = useQuery(
    orpc.touristStatistics.countryOptions.queryOptions({ input: {} }),
  );

  const countries =
    data?.filter((country) => country.isActive || country.id === arrival?.countryId) ?? [];

  return (
    <>
      <Select value={value} onValueChange={onValueChange} disabled={isPending || !!error}>
        <Select.Trigger id={id}>
          <Select.Value placeholder={t('arrivals.countryPlaceholder', 'Select country')} />
        </Select.Trigger>
        <Select.Content>
          {countries.map((country) => (
            <Select.Item key={country.id} value={country.id}>
              {country.name}
            </Select.Item>
          ))}
        </Select.Content>
      </Select>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error.message}
        </p>
      )}
    </>
  );
};

const ArrivalFormFields = ({
  form,
  arrival,
}: {
  form: UseFormReturn<ArrivalFields>;
  arrival?: TouristArrival;
}) => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });
  const prefix = useId();

  const {
    control,
    formState: { errors },
    register,
  } = form;

  return (
    <>
      <PanelFormRow
        label={t('fields.date', 'Date')}
        icon={IconCalendar}
        htmlFor={`${prefix}-date`}
        required
        error={errors.date?.message}
      >
        <Input
          id={`${prefix}-date`}
          type="date"
          variant="bordered"
          min="0001-01-01"
          max="9999-12-31"
          {...register('date', { required: t('validation.dateRequired', 'Enter a date') })}
        />
      </PanelFormRow>
      <PanelFormRow
        label={t('fields.country', 'Country')}
        icon={IconWorld}
        htmlFor={`${prefix}-country`}
        required
        error={errors.countryId?.message}
      >
        <Controller
          name="countryId"
          control={control}
          rules={{ required: t('validation.countryRequired', 'Select a country') }}
          render={({ field }) => (
            <CountrySelect
              id={`${prefix}-country`}
              value={field.value}
              onValueChange={field.onChange}
              arrival={arrival}
            />
          )}
        />
      </PanelFormRow>
      <PanelFormRow
        label={t('fields.count', 'Count')}
        icon={IconHash}
        htmlFor={`${prefix}-count`}
        required
        error={errors.count?.message}
      >
        <Input
          id={`${prefix}-count`}
          type="number"
          min={0}
          max={2147483647}
          step={1}
          variant="bordered"
          {...register('count', {
            valueAsNumber: true,
            validate: (value) =>
              (Number.isInteger(value) && value >= 0 && value <= 2147483647) ||
              t('validation.countInteger', 'Enter a whole count of 0 or more'),
          })}
        />
      </PanelFormRow>
    </>
  );
};

const ArrivalForm = ({
  arrival,
  onCancel,
  onCreated,
}: {
  arrival?: TouristArrival;
  onCancel?: () => void;
  onCreated?: (id: string) => void;
}) => {
  const refresh = useRefreshTouristStatistics();

  const form = useForm<ArrivalFields>({
    defaultValues: {
      date: arrival?.date ?? '',
      countryId: arrival?.countryId ?? '',
      count: arrival?.count ?? 0,
    },
  });

  const {
    formState: { dirtyFields, isDirty },
    handleSubmit,
    reset,
  } = form;

  const create = useMutation(
    orpc.touristStatistics.createArrival.mutationOptions({
      onSuccess: (saved) => {
        refresh();
        onCreated?.(saved.id);
      },
    }),
  );

  const update = useMutation(
    orpc.touristStatistics.updateArrival.mutationOptions({
      onSuccess: (saved) => {
        refresh();
        reset(saved);
      },
    }),
  );

  const mutation = arrival ? update : create;

  const submit = handleSubmit((fields) => {
    if (!arrival) {
      create.mutate(fields);
    } else if (isDirty) {
      update.mutate({
        id: arrival.id,
        date: dirtyFields.date ? fields.date : undefined,
        countryId: dirtyFields.countryId ? fields.countryId : undefined,
        count: dirtyFields.count ? fields.count : undefined,
      });
    }
  });

  const cancel =
    onCancel ??
    (() => {
      reset();
      mutation.reset();
    });

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      noValidate
      onSubmit={(event) => void submit(event)}
    >
      <PanelFormLayout onCancel={cancel} saving={mutation.isPending}>
        <ArrivalFormFields form={form} arrival={arrival} />
        {mutation.error && (
          <p role="alert" className="text-xs text-destructive">
            {mutation.error.message}
          </p>
        )}
      </PanelFormLayout>
    </form>
  );
};

export const TouristArrivalNew = ({ onCreated, onCancel }: TRecordDraftProps) => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });

  return useMtoCan()('tourist_statistics.manage') ? (
    <ArrivalForm onCreated={onCreated} onCancel={onCancel} />
  ) : (
    <p role="alert" className="p-3 text-xs text-destructive">
      {t('arrivals.forbidden', 'You cannot add arrival counts.')}
    </p>
  );
};

export const TouristArrivalTitle = ({ contentId }: TRecordSlotProps) => {
  const arrival = useArrival(contentId);

  return arrival.isPending ? (
    <Skeleton className="h-4 w-32" />
  ) : (
    <span className="truncate">
      {arrival.data ? `${arrival.data.date} · ${arrival.data.countryName}` : arrival.error?.message}
    </span>
  );
};

export const TouristArrivalDetail = ({ contentId }: TRecordSlotProps) => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });
  const arrival = useArrival(contentId);
  const format = useFormat();
  const canManage = useMtoCan()('tourist_statistics.manage');

  if (arrival.isPending) return <Spinner area="lg" />;

  if (arrival.isError)
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {arrival.error.message}
      </p>
    );

  return (
    <PanelSection title={t('breadcrumb.counts', 'Tourist counts')}>
      {canManage ? (
        <ArrivalForm key={arrival.data.id} arrival={arrival.data} />
      ) : (
        <>
          <PanelField label={t('fields.date', 'Date')} icon={IconCalendar}>
            {arrival.data.date}
          </PanelField>
          <PanelField label={t('fields.country', 'Country')} icon={IconWorld}>
            {arrival.data.countryName}
          </PanelField>
          <PanelField label={t('fields.count', 'Count')} icon={IconHash}>
            {format.number(arrival.data.count)}
          </PanelField>
        </>
      )}
    </PanelSection>
  );
};
