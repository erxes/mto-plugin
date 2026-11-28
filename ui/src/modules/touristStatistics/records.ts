import type { Client } from '@mto/api';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast, useConfirm, useListFilterParams } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { orpc } from '~/orpc.ts';

type ClientProcedures = Client['touristStatistics'];

export type TouristArrival = Awaited<ReturnType<ClientProcedures['getArrival']>>;

export type TouristCountry = Awaited<ReturnType<ClientProcedures['getCountry']>>;

export type TouristStatistic = Awaited<ReturnType<ClientProcedures['summary']>>;

export type TouristRangeStatistic = Awaited<ReturnType<ClientProcedures['rangeSummary']>>;

export const ARRIVAL_TYPE = 'mto:tourist_arrival';
export const COUNTRY_TYPE = 'mto:tourist_country';

export const STATISTIC_PATH = '/mto/tourist-statistics';
export const COUNTS_PATH = `${STATISTIC_PATH}/counts`;
export const COUNTRIES_PATH = `${STATISTIC_PATH}/countries`;

export const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);
export const monthLabel = (month: number) => String(month).padStart(2, '0');

export const useTouristArrivals = () => {
  const params = useListFilterParams();

  return useInfiniteQuery(
    orpc.touristStatistics.listArrivals.infiniteOptions({
      input: (cursor: string | undefined) => ({ ...params, cursor }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    }),
  );
};

export const useTouristCountries = () => {
  const params = useListFilterParams();

  return useInfiniteQuery(
    orpc.touristStatistics.listCountries.infiniteOptions({
      input: (cursor: string | undefined) => ({ ...params, cursor }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    }),
  );
};

export const useRefreshTouristStatistics = () => {
  const queryClient = useQueryClient();

  return () => void queryClient.invalidateQueries({ queryKey: orpc.touristStatistics.key() });
};

export const useDeleteTouristRecords = (recordType: typeof ARRIVAL_TYPE | typeof COUNTRY_TYPE) => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });
  const { confirm } = useConfirm();
  const refresh = useRefreshTouristStatistics();

  const onError = (error: Error) =>
    toast({
      title: t('toast.error', 'Could not delete'),
      description: error.message,
      variant: 'destructive',
    });

  const arrivals = useMutation(
    orpc.touristStatistics.removeArrivals.mutationOptions({ onError, onSuccess: refresh }),
  );

  const countries = useMutation(
    orpc.touristStatistics.removeCountries.mutationOptions({ onError, onSuccess: refresh }),
  );

  const mutation = recordType === ARRIVAL_TYPE ? arrivals : countries;

  const remove = (ids: string[], afterDelete?: () => void) => {
    const count = ids.length;

    const message =
      recordType === ARRIVAL_TYPE
        ? t('arrivals.removeSelectedConfirm', 'Delete {{count}} selected arrival counts?', {
            count,
          })
        : t('countries.removeSelectedConfirm', 'Delete {{count}} selected countries?', { count });

    void confirm({
      message,
      options: { okLabel: t('actions.delete', 'Delete'), variants: { ok: 'destructive' } },
    }).then(() => mutation.mutate({ ids }, { onSuccess: afterDelete }));
  };

  return { remove, isPending: mutation.isPending };
};
