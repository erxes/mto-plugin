import type { InferClientOutputs } from '@orpc/client';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Client } from '@mto/api';
import {
  toast,
  useConfirm,
  type useListFilterParams,
  useOpenRecord,
  useRecordPanel,
} from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { orpc, PLUGIN } from '~/orpc.ts';

type Outputs = InferClientOutputs<Client>['categories'];

export type Category = Outputs['get'];

type CategoryOption = Outputs['options'][number];

export const CATEGORY_TYPE = `${PLUGIN}:category`;

export const useCategories = (filters: ReturnType<typeof useListFilterParams>) =>
  useInfiniteQuery(
    orpc.categories.list.infiniteOptions({
      input: (cursor: string | undefined) => ({ cursor, ...filters }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    }),
  );

export const useCategory = (id: string) =>
  useQuery(orpc.categories.get.queryOptions({ input: { id } }));

export const useCategoryAccess = () => useQuery(orpc.categories.access.queryOptions({ input: {} }));

export const useCategoryOptions = (
  input: { ids?: string[]; onlyParents?: boolean; search?: string } = {},
  enabled = true,
) => useQuery(orpc.categories.options.queryOptions({ input, enabled }));

export const categoryLabel = (category: CategoryOption, mongolian: boolean) => {
  const name = mongolian ? category.nameMn : category.nameEn;
  const parentName = mongolian ? category.parentNameMn : category.parentNameEn;

  return parentName ? `${parentName} / ${name}` : name;
};

export const useRemoveCategory = () => {
  const { t } = useTranslation('mto');
  const { confirm } = useConfirm();
  const { dismiss } = useOpenRecord();
  const panel = useRecordPanel();
  const client = useQueryClient();

  const remove = useMutation(
    orpc.categories.remove.mutationOptions({
      onSuccess: async ({ id }) => {
        if (panel?.record.contentType === CATEGORY_TYPE && panel.record.contentId === id)
          panel.dismiss();
        else dismiss({ contentType: CATEGORY_TYPE, contentId: id });

        await client.invalidateQueries({ queryKey: orpc.key() });
      },
      onError: (error) =>
        toast({
          variant: 'destructive',
          title: t('delete-failed', 'Could not delete'),
          description: error.message,
        }),
    }),
  );

  return {
    remove: (id: string) =>
      void confirm({ message: t('delete-category-confirm', 'Delete this category?') }).then(() =>
        remove.mutate({ id }),
      ),
    isPending: remove.isPending,
  };
};
