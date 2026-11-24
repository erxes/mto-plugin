import {
  IconCalendar,
  IconCode,
  IconHash,
  IconTag,
  IconToggleRight,
  IconUsers,
  IconWorld,
} from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  RecordTable,
  RecordTableInlineCell,
  Select,
  toast,
  type RecordTableColumnDef,
  useFormat,
} from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { orpc } from '~/orpc.ts';
import { RecordLinkCell } from '~/components/RecordLinkCell.tsx';
import { TouristList, TouristRecordMenu } from './listControls.tsx';
import {
  ARRIVAL_TYPE,
  COUNTRIES_PATH,
  COUNTRY_TYPE,
  COUNTS_PATH,
  monthLabel,
  MONTHS,
  type TouristArrival,
  type TouristCountry,
  useRefreshTouristStatistics,
  useTouristArrivals,
  useTouristCountries,
} from './records.ts';

const NumberCell = ({ value }: { value: number }) => {
  const format = useFormat();

  return (
    <RecordTableInlineCell className="justify-end">
      <span className="tabular-nums">{format.number(value)}</span>
    </RecordTableInlineCell>
  );
};

const CountryStatus = ({ country }: { country: TouristCountry }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });
  const canManage = useMtoCan()('tourist_statistics.manage');
  const refresh = useRefreshTouristStatistics();

  const update = useMutation(
    orpc.touristStatistics.updateCountry.mutationOptions({
      onSuccess: refresh,
      onError: (error) =>
        toast({
          title: t('toast.error', 'Error'),
          description: error.message,
          variant: 'destructive',
        }),
    }),
  );

  if (!canManage)
    return (
      <span className="px-2">
        {country.isActive ? t('columns.yes', 'Yes') : t('columns.no', 'No')}
      </span>
    );

  return (
    <Select
      value={String(country.isActive)}
      onValueChange={(value) => update.mutate({ id: country.id, isActive: value === 'true' })}
      disabled={update.isPending}
    >
      <Select.Trigger aria-label={t('columns.isActive', 'Active')} className="w-full">
        <Select.Value />
      </Select.Trigger>
      <Select.Content>
        <Select.Item value="true">{t('columns.yes', 'Yes')}</Select.Item>
        <Select.Item value="false">{t('columns.no', 'No')}</Select.Item>
      </Select.Content>
    </Select>
  );
};

const useCountryColumns = (): RecordTableColumnDef<TouristCountry>[] => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });

  return [
    {
      id: 'more',
      size: 33,
      header: () => <RecordTable.ColumnSelector />,
      cell: ({ row }) => <TouristRecordMenu recordType={COUNTRY_TYPE} id={row.original.id} />,
    },
    RecordTable.checkboxColumnOf<TouristCountry>(),
    {
      id: 'name',
      size: 280,
      header: () => <RecordTable.InlineHead label={t('columns.name', 'Name')} icon={IconTag} />,
      cell: ({ row }) => (
        <RecordLinkCell contentType={COUNTRY_TYPE} id={row.original.id}>
          <span className="truncate">{row.original.name}</span>
        </RecordLinkCell>
      ),
    },
    {
      id: 'code',
      size: 140,
      header: () => <RecordTable.InlineHead label={t('columns.code', 'Code')} icon={IconCode} />,
      cell: ({ row }) => (
        <RecordTableInlineCell>
          <span className="truncate">{row.original.code}</span>
        </RecordTableInlineCell>
      ),
    },
    {
      id: 'order',
      size: 100,
      header: () => <RecordTable.InlineHead label={t('columns.order', 'Order')} icon={IconHash} />,
      cell: ({ row }) => <NumberCell value={row.original.order} />,
    },
    {
      id: 'isActive',
      size: 110,
      header: () => (
        <RecordTable.InlineHead label={t('columns.isActive', 'Active')} icon={IconToggleRight} />
      ),
      cell: ({ row }) => <CountryStatus country={row.original} />,
    },
  ];
};

const useArrivalColumns = (): RecordTableColumnDef<TouristArrival>[] => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });

  return [
    {
      id: 'more',
      size: 33,
      header: () => <RecordTable.ColumnSelector />,
      cell: ({ row }) => <TouristRecordMenu recordType={ARRIVAL_TYPE} id={row.original.id} />,
    },
    RecordTable.checkboxColumnOf<TouristArrival>(),
    {
      id: 'date',
      size: 150,
      header: () => (
        <RecordTable.InlineHead label={t('columns.date', 'Date')} icon={IconCalendar} />
      ),
      cell: ({ row }) => (
        <RecordLinkCell contentType={ARRIVAL_TYPE} id={row.original.id}>
          <span className="truncate">{row.original.date}</span>
        </RecordLinkCell>
      ),
    },
    {
      id: 'country',
      size: 240,
      header: () => (
        <RecordTable.InlineHead label={t('columns.country', 'Country')} icon={IconWorld} />
      ),
      cell: ({ row }) => (
        <RecordTableInlineCell>
          <span className="truncate">{row.original.countryName}</span>
        </RecordTableInlineCell>
      ),
    },
    {
      id: 'count',
      size: 140,
      header: () => <RecordTable.InlineHead label={t('columns.count', 'Count')} icon={IconHash} />,
      cell: ({ row }) => <NumberCell value={row.original.count} />,
    },
  ];
};

export const TouristCountriesPage = () => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });
  const countries = useTouristCountries();
  const columns = useCountryColumns();

  return (
    <TouristList
      recordType={COUNTRY_TYPE}
      label={t('breadcrumb.countries', 'Countries')}
      path={COUNTRIES_PATH}
      icon={IconWorld}
      add={t('countries.add', 'Add country')}
      all={t('countries.all', 'All countries')}
      empty={t('countries.emptyTitle', 'No countries found')}
      fields={[
        { path: 'subject.name', label: t('columns.name', 'Name'), type: 'text', icon: IconTag },
        { path: 'subject.code', label: t('columns.code', 'Code'), type: 'text', icon: IconCode },
        {
          path: 'subject.order',
          label: t('columns.order', 'Order'),
          type: 'number',
          icon: IconHash,
        },
        {
          path: 'subject.isActive',
          label: t('columns.isActive', 'Active'),
          type: 'boolean',
          icon: IconToggleRight,
        },
      ]}
      columns={columns}
      items={countries.data?.pages.flatMap((page) => page.items) ?? []}
      totalCount={countries.data?.pages[0]?.totalCount}
      loading={countries.isPending}
      error={countries.error}
      hasNextPage={countries.hasNextPage}
      onFetchMore={() => void countries.fetchNextPage({ cancelRefetch: false })}
      stickyColumn="name"
    />
  );
};

export const TouristCountsPage = () => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });
  const arrivals = useTouristArrivals();
  const options = useQuery(orpc.touristStatistics.countryOptions.queryOptions({ input: {} }));
  const columns = useArrivalColumns();

  return (
    <TouristList
      recordType={ARRIVAL_TYPE}
      label={t('breadcrumb.counts', 'Tourist counts')}
      path={COUNTS_PATH}
      icon={IconUsers}
      add={t('arrivals.add', 'Add count')}
      all={t('arrivals.all', 'All counts')}
      empty={t('arrivals.emptyTitle', 'No tourist counts found')}
      fields={[
        {
          path: 'subject.date',
          label: t('columns.date', 'Date'),
          type: 'date',
          icon: IconCalendar,
        },
        {
          path: 'subject.year',
          label: t('filters.year', 'Year'),
          type: 'number',
          icon: IconCalendar,
        },
        {
          path: 'subject.month',
          label: t('filters.month', 'Month'),
          type: 'select',
          icon: IconCalendar,
          options: MONTHS.map((month) => ({ value: String(month), label: monthLabel(month) })),
        },
        {
          path: 'subject.countryId',
          label: t('columns.country', 'Country'),
          type: 'select',
          icon: IconWorld,
          options: options.data?.map(({ id, name }) => ({ value: id, label: name })),
        },
        {
          path: 'subject.count',
          label: t('columns.count', 'Count'),
          type: 'number',
          icon: IconHash,
        },
      ]}
      columns={columns}
      items={arrivals.data?.pages.flatMap((page) => page.items) ?? []}
      totalCount={arrivals.data?.pages[0]?.totalCount}
      loading={arrivals.isPending}
      error={arrivals.error}
      hasNextPage={arrivals.hasNextPage}
      onFetchMore={() => void arrivals.fetchNextPage({ cancelRefetch: false })}
      stickyColumn="date"
    />
  );
};
