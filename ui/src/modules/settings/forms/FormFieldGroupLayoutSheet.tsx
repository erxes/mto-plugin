import { closestCenter, DndContext, type DragEndEvent } from '@dnd-kit/core';
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { IconGripVertical } from '@tabler/icons-react';
import { Button, cn, Empty, Sheet, Spinner, useSortList, useSortRoleDescription } from 'erxes-ui';
import { useAtom } from 'jotai';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { RegistrationMembershipTypeId } from '@/contacts/useContacts.ts';
import { useSortSensors } from '~/hooks/useSortSensors.ts';
import { FIELD_TYPE_ICONS } from './fieldTypes.ts';
import { orderChange } from './reorder.ts';
import { activeLayoutGroupState } from './states.ts';
import type { FormFieldGroup, FormFieldRow, FormFields } from './useFields.ts';
import { useEditFormField } from './useFormFieldMutations.ts';

const LayoutItem = ({ row }: { row: FormFieldRow }) => {
  const { t } = useTranslation('mto');
  const Icon = FIELD_TYPE_ICONS[row.type];

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: row.key,
    attributes: { roleDescription: useSortRoleDescription() },
  });

  return (
    <div
      ref={setNodeRef}
      style={{
        '--sortable-transform': CSS.Transform.toString(transform),
        '--sortable-transition': transition,
      }}
      className={cn(
        'sortable flex items-center gap-2 rounded-md border bg-background px-2 py-1.5 text-sm',
        isDragging && 'z-10 opacity-40',
        row.hidden && 'text-muted-foreground',
      )}
    >
      <Button
        variant="ghost"
        size="icon"
        tone="muted"
        className="size-6 shrink-0 cursor-grab"
        aria-label={t('settings.forms.reorderQuestion', 'Reorder {{name}}', { name: row.label })}
        {...attributes}
        {...listeners}
      >
        <IconGripVertical />
      </Button>
      <Icon className="size-4 shrink-0" />
      <span className="truncate">{row.label}</span>
    </div>
  );
};

const GroupLayoutEditor = ({
  group,
  type,
  onClose,
}: {
  group: FormFieldGroup;
  type: RegistrationMembershipTypeId;
  onClose: () => void;
}) => {
  const { t } = useTranslation('mto');
  const [items, setItems] = useState(group.rows);
  const { mutate, isPending } = useEditFormField(type);
  const sensors = useSortSensors();

  const sortList = useSortList((id) => items.find((item) => item.key === id)?.label ?? String(id));

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;

    setItems((current) => {
      const from = current.findIndex((item) => item.key === active.id);
      const to = current.findIndex((item) => item.key === over.id);

      return from === -1 || to === -1 ? current : arrayMove(current, from, to);
    });
  };

  const save = () => {
    if (items.every((item, index) => item.key === group.rows[index]?.key)) {
      onClose();

      return;
    }

    mutate(
      orderChange(
        group.key,
        items.map(({ key }) => key),
      ),
      { onSuccess: onClose },
    );
  };

  return (
    <>
      <Sheet.Content className="overflow-y-auto">
        {items.length === 0 ? (
          <Empty>
            <Empty.Description>
              {t('settings.forms.noQuestions', 'No questions found')}
            </Empty.Description>
          </Empty>
        ) : (
          <DndContext
            {...sortList}
            collisionDetection={closestCenter}
            modifiers={[restrictToVerticalAxis, restrictToParentElement]}
            onDragEnd={handleDragEnd}
            sensors={sensors}
          >
            <SortableContext
              items={items.map((item) => item.key)}
              strategy={verticalListSortingStrategy}
            >
              <div className="flex flex-col gap-1">
                {items.map((row) => (
                  <LayoutItem key={row.key} row={row} />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </Sheet.Content>
      <Sheet.Footer>
        <Button type="button" variant="ghost" onClick={onClose} disabled={isPending}>
          {t('settings.forms.cancel', 'Cancel')}
        </Button>
        <Button onClick={save} disabled={isPending || items.length === 0}>
          {isPending && <Spinner size="sm" />}
          {t('settings.forms.save', 'Save')}
        </Button>
      </Sheet.Footer>
    </>
  );
};

export const FormFieldGroupLayoutSheet = ({
  type,
  fields,
}: {
  type: RegistrationMembershipTypeId;
  fields: FormFields;
}) => {
  const { t } = useTranslation('mto');
  const [active, setActive] = useAtom(activeLayoutGroupState);
  const close = () => setActive(null);

  const group = fields.tabs
    .flatMap(({ groups }) => groups)
    .find(({ key, editable }) => editable && key === active);

  return (
    <Sheet
      open={!!group}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Sheet.View>
        {group && (
          <>
            <Sheet.Header>
              <Sheet.Title>{t('settings.forms.layout', 'Layout')}</Sheet.Title>
              <Sheet.Description>{group.path}</Sheet.Description>
              <Sheet.Close />
            </Sheet.Header>
            <GroupLayoutEditor key={group.key} group={group} type={type} onClose={close} />
          </>
        )}
      </Sheet.View>
    </Sheet>
  );
};
