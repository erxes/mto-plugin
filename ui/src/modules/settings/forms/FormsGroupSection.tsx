import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { IconDots, IconGripVertical, IconLayoutRows } from '@tabler/icons-react';
import {
  Badge,
  Button,
  cn,
  Collapsible,
  DropdownMenu,
  Empty,
  RecordTable,
  useSortRoleDescription,
} from 'erxes-ui';
import { useSetAtom } from 'jotai';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormsColumns } from './formsColumns.tsx';
import { FormsRow } from './FormsRow.tsx';
import { activeLayoutGroupState } from './states.ts';
import type { FormFieldGroup } from './useFields.ts';

const FormsGroupActions = ({ group }: { group: FormFieldGroup }) => {
  const { t } = useTranslation('mto');
  const setLayoutGroup = useSetAtom(activeLayoutGroupState);

  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="size-7 shrink-0"
            aria-label={t('settings.forms.actions', 'Actions for {{name}}', { name: group.title })}
            onClick={(event) => event.stopPropagation()}
          />
        }
      >
        <IconDots />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content className="min-w-48" onClick={(event) => event.stopPropagation()}>
        <DropdownMenu.Item onClick={() => setLayoutGroup(group.key)}>
          <IconLayoutRows />
          {t('settings.forms.layout', 'Layout')}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
  );
};

type GroupShellProps = {
  group: FormFieldGroup;
  handle?: ReactNode;
  actions?: ReactNode;
};

const GroupShell = ({ group, handle, actions }: GroupShellProps) => {
  const { t } = useTranslation('mto');
  const columns = useFormsColumns();
  const [toggled, setToggled] = useState<boolean>();
  const open = toggled ?? group.rows.length > 0;

  return (
    <Collapsible open={open} onOpenChange={setToggled}>
      <div className="relative flex items-center gap-1">
        {handle ?? <span className="size-7 shrink-0" />}
        <Collapsible.Trigger
          render={<Button variant="secondary" className="w-full justify-start" />}
        >
          <Collapsible.TriggerIcon />
          {group.title}
          <Badge variant="secondary" className="ml-1">
            {group.rows.length}
          </Badge>
          {group.fixed && (
            <Badge variant="muted" size="sm">
              {t('settings.forms.fixed', 'Fixed')}
            </Badge>
          )}
        </Collapsible.Trigger>
        {actions ?? <span className="size-7 shrink-0" />}
      </div>
      <Collapsible.Panel className="mt-2">
        {group.rows.length === 0 ? (
          <Empty variant="outline">
            <Empty.Description>
              {t('settings.forms.noQuestions', 'No questions found')}
            </Empty.Description>
          </Empty>
        ) : (
          <RecordTable.Provider
            columns={columns}
            data={group.rows}
            stickyColumns={['more', 'name']}
            variant="inset"
          >
            <RecordTable.Scroll className="h-auto" viewportClassName="max-h-96">
              <RecordTable>
                <RecordTable.Header />
                <RecordTable.Body>
                  <RecordTable.RowList Row={FormsRow} />
                </RecordTable.Body>
              </RecordTable>
            </RecordTable.Scroll>
          </RecordTable.Provider>
        )}
      </Collapsible.Panel>
    </Collapsible>
  );
};

const SortableGroupSection = ({ group, actions }: Omit<GroupShellProps, 'handle'>) => {
  const { t } = useTranslation('mto');

  const { attributes, isDragging, listeners, setNodeRef, transform, transition } = useSortable({
    id: group.key,
    attributes: { roleDescription: useSortRoleDescription() },
  });

  return (
    <div
      ref={setNodeRef}
      className={cn('sortable', isDragging && 'z-10 opacity-40')}
      style={{
        '--sortable-transform': CSS.Transform.toString(transform),
        '--sortable-transition': transition,
      }}
    >
      <GroupShell
        group={group}
        actions={actions}
        handle={
          <Button
            variant="ghost"
            size="icon"
            tone="muted"
            className="shrink-0 cursor-grab"
            aria-label={t('settings.forms.reorderGroup', 'Reorder group')}
            {...attributes}
            {...listeners}
          >
            <IconGripVertical />
          </Button>
        }
      />
    </div>
  );
};

export const FormsGroupSection = ({
  group,
  sortable = false,
}: {
  group: FormFieldGroup;
  sortable?: boolean;
}) => {
  const actions = group.editable ? <FormsGroupActions group={group} /> : undefined;

  return sortable ? (
    <SortableGroupSection group={group} actions={actions} />
  ) : (
    <GroupShell group={group} actions={actions} />
  );
};
