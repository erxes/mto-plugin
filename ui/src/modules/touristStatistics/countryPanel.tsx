import { IconCode, IconHash, IconTag, IconToggleRight } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Input,
  PanelField,
  PanelFormLayout,
  PanelFormRow,
  PanelSection,
  Skeleton,
  Spinner,
  Switch,
  type TRecordDraftProps,
  type TRecordSlotProps,
  useFormat,
} from 'erxes-ui';
import { useId } from 'react';
import { Controller, useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { orpc } from '~/orpc.ts';
import { type TouristCountry, useRefreshTouristStatistics } from './records.ts';

const useCountry = (id: string) =>
  useQuery(orpc.touristStatistics.getCountry.queryOptions({ input: { id } }));

type CountryFields = Pick<TouristCountry, 'name' | 'code' | 'order' | 'isActive'>;

const CountryFormFields = ({ form }: { form: UseFormReturn<CountryFields> }) => {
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
        label={t('fields.name', 'Name')}
        icon={IconTag}
        htmlFor={`${prefix}-name`}
        required
        error={errors.name?.message}
      >
        <Input
          id={`${prefix}-name`}
          variant="bordered"
          maxLength={200}
          {...register('name', {
            validate: (value) =>
              Boolean(value.trim()) || t('validation.nameRequired', 'Enter a name'),
          })}
        />
      </PanelFormRow>
      <PanelFormRow label={t('fields.code', 'Code')} icon={IconCode} htmlFor={`${prefix}-code`}>
        <Input id={`${prefix}-code`} variant="bordered" maxLength={40} {...register('code')} />
      </PanelFormRow>
      <PanelFormRow
        label={t('fields.order', 'Order')}
        icon={IconHash}
        htmlFor={`${prefix}-order`}
        error={errors.order?.message}
      >
        <Input
          id={`${prefix}-order`}
          type="number"
          step={1}
          variant="bordered"
          {...register('order', {
            valueAsNumber: true,
            validate: (value) =>
              (Number.isInteger(value) && value >= -2147483648 && value <= 2147483647) ||
              t('validation.orderInteger', 'Order must be a whole number'),
          })}
        />
      </PanelFormRow>
      <PanelFormRow
        label={t('fields.isActive', 'Active')}
        icon={IconToggleRight}
        htmlFor={`${prefix}-active`}
      >
        <Controller
          name="isActive"
          control={control}
          render={({ field }) => (
            <Switch
              id={`${prefix}-active`}
              checked={field.value}
              onCheckedChange={field.onChange}
            />
          )}
        />
      </PanelFormRow>
    </>
  );
};

const CountryForm = ({
  country,
  onCancel,
  onCreated,
}: {
  country?: TouristCountry;
  onCancel?: () => void;
  onCreated?: (id: string) => void;
}) => {
  const refresh = useRefreshTouristStatistics();

  const form = useForm<CountryFields>({
    defaultValues: {
      name: country?.name ?? '',
      code: country?.code ?? '',
      order: country?.order ?? 0,
      isActive: country?.isActive ?? true,
    },
  });

  const {
    formState: { dirtyFields, isDirty },
    handleSubmit,
    reset,
  } = form;

  const create = useMutation(
    orpc.touristStatistics.createCountry.mutationOptions({
      onSuccess: (created) => {
        refresh();
        onCreated?.(created.id);
      },
    }),
  );

  const update = useMutation(
    orpc.touristStatistics.updateCountry.mutationOptions({
      onSuccess: (saved) => {
        refresh();
        reset(saved);
      },
    }),
  );

  const mutation = country ? update : create;

  const submit = handleSubmit((fields) => {
    if (!country) {
      create.mutate(fields);
    } else if (isDirty) {
      update.mutate({
        id: country.id,
        name: dirtyFields.name ? fields.name : undefined,
        code: dirtyFields.code ? fields.code : undefined,
        order: dirtyFields.order ? fields.order : undefined,
        isActive: dirtyFields.isActive ? fields.isActive : undefined,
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
        <CountryFormFields form={form} />
        {mutation.error && (
          <p role="alert" className="text-xs text-destructive">
            {mutation.error.message}
          </p>
        )}
      </PanelFormLayout>
    </form>
  );
};

export const TouristCountryNew = ({ onCreated, onCancel }: TRecordDraftProps) => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });

  return useMtoCan()('tourist_statistics.manage') ? (
    <CountryForm onCreated={onCreated} onCancel={onCancel} />
  ) : (
    <p role="alert" className="p-3 text-xs text-destructive">
      {t('countries.forbidden', 'You cannot add countries.')}
    </p>
  );
};

export const TouristCountryTitle = ({ contentId }: TRecordSlotProps) => {
  const country = useCountry(contentId);

  return country.isPending ? (
    <Skeleton className="h-4 w-32" />
  ) : (
    <span className="truncate">{country.data?.name ?? country.error?.message}</span>
  );
};

export const TouristCountryDetail = ({ contentId }: TRecordSlotProps) => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });
  const country = useCountry(contentId);
  const format = useFormat();
  const canManage = useMtoCan()('tourist_statistics.manage');

  if (country.isPending) return <Spinner area="lg" />;

  if (country.isError)
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {country.error.message}
      </p>
    );

  return (
    <PanelSection title={t('fields.country', 'Country')}>
      {canManage ? (
        <CountryForm key={country.data.id} country={country.data} />
      ) : (
        <>
          <PanelField label={t('fields.name', 'Name')} icon={IconTag}>
            {country.data.name}
          </PanelField>
          <PanelField label={t('fields.code', 'Code')} icon={IconCode}>
            {country.data.code}
          </PanelField>
          <PanelField label={t('fields.order', 'Order')} icon={IconHash}>
            {format.number(country.data.order)}
          </PanelField>
          <PanelField label={t('fields.isActive', 'Active')} icon={IconToggleRight}>
            {country.data.isActive ? t('columns.yes', 'Yes') : t('columns.no', 'No')}
          </PanelField>
        </>
      )}
    </PanelSection>
  );
};
