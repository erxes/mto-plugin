import { IconArchive } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, CommandBar, RecordTable, Separator, toast, useConfirm } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { orpc } from '~/orpc.ts';
import { invalidateRegistrationQueries } from './cache.ts';

export const RegistrationBulkArchive = ({
  applicationIds,
}: {
  applicationIds?: ReadonlyMap<string, string>;
}) => {
  const { t } = useTranslation('mto');
  const { confirm } = useConfirm();
  const cache = useQueryClient();
  const { table } = RecordTable.useRecordTable();

  const selectedRows = RecordTable.useRecordTableState(({ rowSelection }, current) =>
    current
      .getRowModel()
      .rows.filter((row) => rowSelection[row.id])
      .map(({ id }) => id),
  );

  const applicationIdOf = (rowId: string) => (applicationIds ? applicationIds.get(rowId) : rowId);
  const ids = selectedRows.flatMap((rowId) => applicationIdOf(rowId) ?? []);

  const archive = useMutation({
    mutationFn: async (selected: string[]) => {
      const settled = await Promise.allSettled(
        selected.map((id) => orpc.registrations.archive.call({ id })),
      );

      const archived = settled.flatMap((record) =>
        record.status === 'fulfilled' ? [record.value.id] : [],
      );

      return { archived, failed: settled.length - archived.length };
    },
    onSuccess: async ({ archived, failed }) => {
      const removed = new Set(archived);

      table.setRowSelection((selection) =>
        Object.fromEntries(
          Object.entries(selection).filter(([id]) => !removed.has(applicationIdOf(id) ?? '')),
        ),
      );

      if (failed) {
        toast({
          title: t('application.archive-partial', 'Could not archive {{count}} applications', {
            count: failed,
          }),
          description: t(
            'application.archive-retry',
            'Applications that could not be archived remain selected.',
          ),
          variant: 'destructive',
        });
      }

      await invalidateRegistrationQueries(cache);
    },
  });

  const archiveSelected = () =>
    void confirm({
      message: t('application.archive-selected-confirm', 'Archive the selected applications?'),
      options: { variants: { ok: 'destructive' } },
    }).then(
      () => archive.mutate(ids),
      () => undefined,
    );

  return (
    <CommandBar open={selectedRows.length > 0}>
      <CommandBar.Bar>
        <CommandBar.Value onClose={() => table.resetRowSelection(true)}>
          {t('records-selected', '{{count}} selected', { count: selectedRows.length })}
        </CommandBar.Value>
        {ids.length > 0 && (
          <>
            <Separator.Inline />
            <Button variant="secondary" disabled={archive.isPending} onClick={archiveSelected}>
              <IconArchive />
              {t('application.archive', 'Archive')}
            </Button>
          </>
        )}
      </CommandBar.Bar>
    </CommandBar>
  );
};
