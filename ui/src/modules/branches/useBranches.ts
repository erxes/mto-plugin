import type { InferClientOutputs } from '@orpc/client';
import {
  skipToken,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { Client } from '@mto/api';
import { toast, useListFilterParams } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { orpc, PLUGIN } from '~/orpc.ts';

export type Branch = InferClientOutputs<Client>['branches']['get'];

export const BRANCH_TYPE = `${PLUGIN}:branch`;

export const BRANCH_CATEGORIES: Branch['category'][] = ['market', 'professional', 'province'];
export const BRANCH_RIGHTS: Branch['rights'][] = ['full', 'limited'];

export const useBranches = () => {
  const filters = useListFilterParams();

  return useInfiniteQuery(
    orpc.branches.list.infiniteOptions({
      input: (cursor: string | undefined) => ({ cursor, ...filters }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    }),
  );
};

export const useBranch = (id: string) =>
  useQuery(orpc.branches.get.queryOptions({ input: { id } }));

export const useBranchOptions = () => {
  const canView = useMtoCan()('branch.view');

  const { data } = useQuery(
    orpc.branches.list.queryOptions({ input: canView ? { limit: 100 } : skipToken }),
  );

  return (data?.items ?? []).map((branch) => ({ value: branch.id, label: branch.name }));
};

export const useBranchLabels = () => {
  const { t } = useTranslation('mto');

  return {
    category: {
      market: t('category-market', 'Market'),
      professional: t('category-professional', 'Professional'),
      province: t('category-province', 'Regional'),
    } satisfies Record<Branch['category'], string>,
    rights: {
      full: t('rights-full', 'Full rights'),
      limited: t('rights-limited', 'Limited rights'),
    } satisfies Record<Branch['rights'], string>,
  };
};

export const useRemoveBranch = () => {
  const { t } = useTranslation('mto');
  const queryClient = useQueryClient();

  return useMutation(
    orpc.branches.remove.mutationOptions({
      onSuccess: () => {
        toast({ variant: 'success', title: t('deleted', 'Deleted') });

        return queryClient.invalidateQueries({ queryKey: orpc.key() });
      },
      onError: (error) => {
        toast({
          variant: 'destructive',
          title: t('delete-failed', 'Could not delete'),
          description: error.message,
        });
      },
    }),
  );
};
