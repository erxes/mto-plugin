import { IconArrowDown, IconArrowUp, IconEdit, IconTrash } from '@tabler/icons-react';
import {
  Badge,
  Checkbox,
  DropdownMenu,
  RecordTable,
  type RecordTableColumnDef,
  RecordTableInlineCell,
  Switch,
  TextOverflowTooltip,
} from 'erxes-ui';
import { useAtom, useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import { FIELD_TYPE_ICONS, useFieldTypeLabels } from './fieldTypes.ts';
import { useOpenArchiveTarget } from './FormFieldArchiveDialog.tsx';
import { builtInChange, requiredChange } from './formFieldChanges.ts';
import { canMove, moveChange } from './reorder.ts';
import { activeFormFieldState, selectedFieldIdsState } from './states.ts';
import type { FormFieldRow } from './useFields.ts';
import { useEditFormField } from './useFormFieldMutations.ts';

const FormFieldNameCell = ({ row }: { row: FormFieldRow }) => {
  const { t } = useTranslation('mto');

  return (
    <RecordTableInlineCell>
      <div className="flex items-center gap-2 overflow-hidden">
        <TextOverflowTooltip value={row.label} className="w-auto" />
        {row.custom && (
          <Badge variant="secondary" size="sm" className="shrink-0">
            {t('settings.forms.added', 'Added')}
          </Badge>
        )}
      </div>
    </RecordTableInlineCell>
  );
};

const FormFieldTypeCell = ({ row }: { row: FormFieldRow }) => {
  const labels = useFieldTypeLabels();
  const Icon = FIELD_TYPE_ICONS[row.type];

  return (
    <RecordTableInlineCell>
      <div className="flex items-center gap-2 overflow-hidden text-muted-foreground">
        <Icon className="size-4 shrink-0" />
        <span className="truncate">{labels[row.type]}</span>
      </div>
    </RecordTableInlineCell>
  );
};

const FormFieldRequiredCell = ({ row, label }: { row: FormFieldRow; label: string }) => {
  const { mutate } = useEditFormField(row.membershipTypeId);

  return (
    <RecordTableInlineCell>
      <div className="flex w-full items-center justify-center">
        <Switch
          onClick={(event) => event.stopPropagation()}
          size="sm"
          aria-label={label}
          disabled={!row.editable}
          checked={row.required}
          onCheckedChange={(value) => mutate(requiredChange(row, value))}
        />
      </div>
    </RecordTableInlineCell>
  );
};

const FormFieldShownCell = ({ row, label }: { row: FormFieldRow; label: string }) => {
  const { mutate } = useEditFormField(row.membershipTypeId);
  const locked = row.editable && !row.hidden && row.lock !== undefined;

  if (row.custom) return null;

  return (
    <RecordTableInlineCell>
      <div
        className="flex w-full items-center justify-center"
        title={locked ? row.lock : undefined}
      >
        <Switch
          onClick={(event) => event.stopPropagation()}
          size="sm"
          aria-label={label}
          disabled={!row.editable || locked}
          checked={!row.hidden}
          onCheckedChange={(value) => mutate(builtInChange(row, { hidden: !value }))}
        />
      </div>
    </RecordTableInlineCell>
  );
};

const FormFieldMoreCell = ({ row }: { row: FormFieldRow }) => {
  const { t } = useTranslation('mto');
  const setActive = useSetAtom(activeFormFieldState);
  const { mutate } = useEditFormField(row.membershipTypeId);
  const openArchive = useOpenArchiveTarget();

  if (!row.editable) return null;

  const label = `«${row.label}»`;

  const remove = () =>
    row.custom
      ? openArchive({ kind: 'fields', keys: [row.key], label }, row.dependents)
      : openArchive(
          { kind: 'fields', keys: [row.key], rows: [row], label, builtIn: true },
          [],
          row.lock,
        );

  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        render={
          <RecordTable.MoreButton
            aria-label={t('settings.forms.actions', 'Actions for {{name}}', { name: row.label })}
            onClick={(event) => event.stopPropagation()}
          />
        }
      />
      <DropdownMenu.Content align="start" onClick={(event) => event.stopPropagation()}>
        <DropdownMenu.Item onClick={() => setActive(row.id)}>
          <IconEdit />
          {t('settings.forms.edit', 'Edit')}
        </DropdownMenu.Item>
        <DropdownMenu.Item disabled={!canMove(row, -1)} onClick={() => mutate(moveChange(row, -1))}>
          <IconArrowUp />
          {t('settings.forms.moveUp', 'Move up')}
        </DropdownMenu.Item>
        <DropdownMenu.Item disabled={!canMove(row, 1)} onClick={() => mutate(moveChange(row, 1))}>
          <IconArrowDown />
          {t('settings.forms.moveDown', 'Move down')}
        </DropdownMenu.Item>
        <DropdownMenu.Item
          variant="destructive"
          disabled={!row.custom && row.hidden}
          onClick={remove}
        >
          <IconTrash />
          {t('settings.forms.remove', 'Remove')}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
  );
};

const FormFieldCheckboxCell = ({ id }: { id: string }) => {
  const [selected, setSelected] = useAtom(selectedFieldIdsState);

  return (
    <RecordTableInlineCell>
      <div className="flex w-full items-center justify-center">
        <Checkbox
          checked={!!selected[id]}
          onClick={(event) => event.stopPropagation()}
          onCheckedChange={(checked) =>
            setSelected((previous) => {
              const { [id]: _, ...rest } = previous;

              return checked ? { ...rest, [id]: true } : rest;
            })
          }
        />
      </div>
    </RecordTableInlineCell>
  );
};

const FormFieldHeaderCheckboxCell = ({ ids }: { ids: string[] }) => {
  const [selected, setSelected] = useAtom(selectedFieldIdsState);
  const all = ids.length > 0 && ids.every((id) => selected[id]);

  return (
    <div className="flex h-8 items-center justify-center">
      <Checkbox
        checked={all}
        indeterminate={!all && ids.some((id) => selected[id])}
        onCheckedChange={(checked) =>
          setSelected((previous) => ({
            ...Object.fromEntries(Object.entries(previous).filter(([id]) => !ids.includes(id))),
            ...(checked ? Object.fromEntries(ids.map((id) => [id, true])) : {}),
          }))
        }
      />
    </div>
  );
};

export const useFormsColumns = (selectable: string[]): RecordTableColumnDef<FormFieldRow>[] => {
  const { t } = useTranslation('mto');
  const required = t('settings.forms.required', 'Required');
  const shown = t('settings.forms.shown', 'Shown');

  return [
    ...(selectable.length
      ? [
          {
            id: 'checkbox',
            header: () => <FormFieldHeaderCheckboxCell ids={selectable} />,
            cell: ({ row }) => <FormFieldCheckboxCell id={row.original.id} />,
            size: 33,
          } satisfies RecordTableColumnDef<FormFieldRow>,
        ]
      : []),
    {
      id: 'name',
      accessorKey: 'label',
      header: () => <RecordTable.InlineHead label={t('settings.forms.question', 'Question')} />,
      cell: ({ row }) => <FormFieldNameCell row={row.original} />,
      size: 440,
    },
    {
      id: 'type',
      accessorKey: 'type',
      header: () => <RecordTable.InlineHead label={t('settings.forms.type', 'Type')} />,
      cell: ({ row }) => <FormFieldTypeCell row={row.original} />,
      size: 170,
    },
    {
      id: 'required',
      accessorKey: 'required',
      header: () => <RecordTable.InlineHead label={required} />,
      cell: ({ row }) => <FormFieldRequiredCell row={row.original} label={required} />,
      size: 90,
    },
    {
      id: 'shown',
      accessorKey: 'hidden',
      header: () => <RecordTable.InlineHead label={shown} />,
      cell: ({ row }) => <FormFieldShownCell row={row.original} label={shown} />,
      size: 90,
    },
    {
      id: 'more',
      cell: ({ row }) => <FormFieldMoreCell row={row.original} />,
      size: 33,
    },
  ];
};
