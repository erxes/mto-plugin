import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast, useConfirm } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { RecordDeleteBar } from '~/components/RecordDeleteBar.tsx';
import { orpc } from '~/orpc.ts';

export const PartnerCommandBar = () => {
  const { t } = useTranslation('mto');
  const { confirm } = useConfirm();
  const queryClient = useQueryClient();

  const remove = useMutation(
    orpc.partners.remove.mutationOptions({
      onSuccess: async () => {
        toast({ variant: 'success', title: t('deleted', 'Deleted') });
        await queryClient.invalidateQueries({ queryKey: orpc.partners.key() });
      },
      onError: (error) =>
        toast({
          title: t('delete-failed', 'Could not delete'),
          description: error.message,
          variant: 'destructive',
        }),
    }),
  );

  const ask = (ids: string[], onSuccess: () => void) =>
    void confirm({
      message: t('delete-partners-confirm', 'Delete the selected partners?'),
      options: { variants: { ok: 'destructive' } },
    }).then(() => remove.mutate({ ids }, { onSuccess }));

  return <RecordDeleteBar onDelete={ask} pending={remove.isPending} />;
};
