import type { InferClientOutputs } from '@orpc/client';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { Client } from '@mto/api';
import { toast, type useListFilterParams } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { orpc } from '~/orpc.ts';

export type Member = InferClientOutputs<Client>['companies']['members']['items'][number];

export type MemberStatus = Member['memberStatus'];

export const MEMBER_STATUSES: MemberStatus[] = ['pending', 'approved', 'suspended'];

export type SettableMemberStatus = Exclude<MemberStatus, 'pending'>;

export const SETTABLE_MEMBER_STATUSES: SettableMemberStatus[] = ['approved', 'suspended'];

export const useMemberStatusLabels = () => {
  const { t } = useTranslation('mto');

  return {
    pending: t('member.pending', 'Waiting for review'),
    approved: t('member.approved', 'Approved'),
    suspended: t('member.suspended', 'Suspended'),
  } satisfies Record<MemberStatus, string>;
};

export const useMembers = (filters: ReturnType<typeof useListFilterParams>) =>
  useInfiniteQuery(
    orpc.companies.members.infiniteOptions({
      input: (cursor: string | undefined) => ({ cursor, ...filters }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.nextCursor ?? undefined,
    }),
  );

export const useSetMemberStatus = () => {
  const { t } = useTranslation('mto');
  const queryClient = useQueryClient();

  return useMutation(
    orpc.companies.setMemberStatus.mutationOptions({
      onSuccess: ({ memberStatus }) => {
        toast({
          variant: 'success',
          title:
            memberStatus === 'approved'
              ? t('member.approved-toast', 'Member approved')
              : t('member.suspended-toast', 'Member suspended'),
        });

        return queryClient.invalidateQueries({ queryKey: orpc.companies.members.key() });
      },
      onError: (error) =>
        toast({
          title: t('member.save-failed', 'Could not change the member'),
          description: error.message,
          variant: 'destructive',
        }),
    }),
  );
};
