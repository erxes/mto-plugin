import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { orpc } from '~/orpc.ts';
import { invalidateRegistrationQueries } from './cache.ts';
import type { StaffRegistrationStatus } from './types.ts';

export const useRegistrationStatusChange = (id: string) => {
  const { t } = useTranslation('mto');
  const cache = useQueryClient();

  return useMutation({
    mutationFn: (status: StaffRegistrationStatus) =>
      orpc.registrations.setStatus.call({ id, status }),
    onSuccess: () => invalidateRegistrationQueries(cache),
    onError: (error) => {
      toast({
        title: t('application.status-change-error', 'Could not change registration status'),
        description: error.message,
        variant: 'destructive',
      });
    },
  });
};
