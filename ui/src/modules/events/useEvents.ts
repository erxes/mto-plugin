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

export type Event = InferClientOutputs<Client>['events']['get'];

export type EventAccess = InferClientOutputs<Client>['events']['access'];

export const canManageEvent = (access: EventAccess | undefined, event: Event) =>
  Boolean(
    access?.canManage &&
    (access.canManageAll ||
      (event.visibility === 'branch_members' &&
        access.managedBranches.some(({ id }) => id === event.branchAssociationId))),
  );

export const EVENT_TYPE = `${PLUGIN}:event`;

export const useEvents = (
  filters: ReturnType<typeof useListFilterParams>,
  visibility?: Event['visibility'],
) =>
  useInfiniteQuery(
    orpc.events.list.infiniteOptions({
      input: (cursor: string | undefined) => ({ cursor, ...filters, visibility }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    }),
  );

export const useEvent = (id: string) => useQuery(orpc.events.get.queryOptions({ input: { id } }));

export const useEventAccess = () => useQuery(orpc.events.access.queryOptions({ input: {} }));

export const useEventLabels = () => {
  const { t } = useTranslation('mto');

  return {
    status: {
      draft: t('event-draft', 'Draft'),
      pending: t('event-pending', 'Pending review'),
      published: t('event-published', 'Published'),
      rejected: t('event-rejected', 'Rejected'),
    } satisfies Record<Event['status'], string>,
    visibility: {
      public: t('public', 'Public'),
      all_members: t('all-members', 'All members'),
      branch_members: t('branch-members', 'Branch members'),
    } satisfies Record<Event['visibility'], string>,
  };
};

export const useRemoveEvent = () => {
  const { t } = useTranslation('mto');
  const { confirm } = useConfirm();
  const { dismiss } = useOpenRecord();
  const panel = useRecordPanel();
  const client = useQueryClient();

  const remove = useMutation(
    orpc.events.remove.mutationOptions({
      onSuccess: async ({ ids }) => {
        for (const id of ids) {
          if (panel?.record.contentType === EVENT_TYPE && panel.record.contentId === id)
            panel.dismiss();
          else dismiss({ contentType: EVENT_TYPE, contentId: id });
        }

        await client.invalidateQueries({ queryKey: orpc.events.key() });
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
      void confirm({ message: t('delete-event-confirm', 'Delete this event?') }).then(() =>
        remove.mutate({ id }),
      ),
    isPending: remove.isPending,
  };
};
