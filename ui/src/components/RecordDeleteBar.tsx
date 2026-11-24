import { IconRepeat, IconTrash } from '@tabler/icons-react';
import { Button, Command, CommandBar, Popover, RecordTable, Separator } from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

export const RecordDeleteBar = ({
  onDelete,
  pending,
}: {
  onDelete: (ids: string[], onSuccess: () => void) => void;
  pending: boolean;
}) => {
  const { t } = useTranslation('mto');
  const { table } = RecordTable.useRecordTable();
  const [open, setOpen] = useState(false);

  const ids = RecordTable.useRecordTableState(({ rowSelection }, current) =>
    current
      .getRowModel()
      .rows.filter((row) => rowSelection[row.id])
      .map((row) => row.id),
  );

  const clear = () => table.resetRowSelection(true);

  const deleteSelected = () => {
    setOpen(false);
    onDelete(ids, clear);
  };

  return (
    <CommandBar open={ids.length > 0}>
      <CommandBar.Bar>
        <CommandBar.Value onClose={clear}>
          {t('records-selected', '{{count}} selected', { count: ids.length })}
        </CommandBar.Value>
        <Separator.Inline />
        <Popover open={open} onOpenChange={setOpen}>
          <Popover.Trigger render={<Button variant="secondary" disabled={pending} />}>
            <IconRepeat />
            {t('record-actions', 'Record actions')}
          </Popover.Trigger>
          <Popover.Content
            variant="flush"
            className="min-w-70"
            align="end"
            side="top"
            sideOffset={10}
            aria-label={t('record-actions', 'Record actions')}
          >
            <Command>
              <Command.List>
                <Command.Group>
                  <Command.Item variant="destructive" onSelect={deleteSelected}>
                    <IconTrash />
                    {t('delete', 'Delete')}
                  </Command.Item>
                </Command.Group>
              </Command.List>
            </Command>
          </Popover.Content>
        </Popover>
      </CommandBar.Bar>
    </CommandBar>
  );
};
