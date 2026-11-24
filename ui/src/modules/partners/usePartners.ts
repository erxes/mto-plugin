import type { InferClientOutputs } from '@orpc/client';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { Client } from '@mto/api';
import type { useListFilterParams } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { orpc, PLUGIN } from '~/orpc.ts';

export type Partner = InferClientOutputs<Client>['partners']['get'];

export const PARTNER_TYPE = `${PLUGIN}:partner`;

export const PARTNER_TYPES: Partner['type'][] = ['support', 'international', 'investor', 'partner'];

export const usePartnerTypes = () => {
  const { t } = useTranslation('mto');

  return {
    support: t('partner-type-support', 'Supporting organization'),
    international: t('partner-type-international', 'International organization'),
    investor: t('partner-type-investor', 'Investor'),
    partner: t('partner-type-partner', 'Partner organization'),
  } satisfies Record<Partner['type'], string>;
};

export const usePartners = (filters: ReturnType<typeof useListFilterParams>) =>
  useInfiniteQuery(
    orpc.partners.list.infiniteOptions({
      input: (cursor: string | undefined) => ({ cursor, ...filters }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    }),
  );

export const usePartner = (id: string) =>
  useQuery(orpc.partners.get.queryOptions({ input: { id } }));
