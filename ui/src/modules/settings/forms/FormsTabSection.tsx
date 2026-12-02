import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { IconDots, IconEdit, IconGripVertical, IconTrash } from '@tabler/icons-react';
import { Badge, Button, cn, DropdownMenu, Empty, useSortRoleDescription } from 'erxes-ui';
import { useSetAtom } from 'jotai';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useOpenArchiveTarget } from './FormFieldArchiveDialog.tsx';
import { activeFormFieldTabState } from './states.ts';
import type { FormFields } from './useFields.ts';

type FormTab = FormFields['tabs'][number];

const FormsTabActions = ({ tab }: { tab: FormTab }) => {
  const { t } = useTranslation('mto');
  const setEditTab = useSetAtom(activeFormFieldTabState);
  const openArchive = useOpenArchiveTarget();

  return (
    <DropdownMenu>
      <DropdownMenu.Trigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="size-7 shrink-0"
            aria-label={t('settings.forms.actions', 'Actions for {{name}}', { name: tab.title })}
          />
        }
      >
        <IconDots />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content className="min-w-48">
        <DropdownMenu.Item onClick={() => setEditTab(tab.key)}>
          <IconEdit />
          {t('settings.forms.edit', 'Edit')}
        </DropdownMenu.Item>
        <DropdownMenu.Item
          variant="destructive"
          onClick={() =>
            openArchive(
              { kind: 'tab', key: tab.key, label: `«${tab.title}»`, builtIn: !tab.custom },
              tab.dependents,
              tab.block,
            )
          }
        >
          <IconTrash />
          {t('settings.forms.remove', 'Remove')}
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu>
  );
};

type TabShellProps = {
  tab: FormTab;
  handle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
};

const TabShell = ({ tab, handle, actions, children }: TabShellProps) => {
  const { t } = useTranslation('mto');

  return (
    <section className="flex flex-col gap-2 pt-2">
      <div className="flex items-center gap-1">
        {handle}
        <h2 className="text-sm font-semibold">{tab.title}</h2>
        {tab.custom && (
          <Badge variant="muted" size="sm">
            {t('settings.forms.added', 'Added')}
          </Badge>
        )}
        <span className="ml-auto" />
        {actions}
      </div>
      {tab.groups.length === 0 ? (
        <Empty variant="outline">
          <Empty.Description>
            {t('settings.forms.noTabGroups', 'No groups yet. Add one with "Add group".')}
          </Empty.Description>
        </Empty>
      ) : (
        children
      )}
    </section>
  );
};

const SortableTabSection = ({ tab, actions, children }: Omit<TabShellProps, 'handle'>) => {
  const { t } = useTranslation('mto');

  const { attributes, isDragging, listeners, setNodeRef, transform, transition } = useSortable({
    id: tab.key,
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
      <TabShell
        tab={tab}
        actions={actions}
        handle={
          <Button
            variant="ghost"
            size="icon"
            tone="muted"
            className="size-7 shrink-0 cursor-grab"
            aria-label={t('settings.forms.reorderTab', 'Reorder tab')}
            {...attributes}
            {...listeners}
          >
            <IconGripVertical />
          </Button>
        }
      >
        {children}
      </TabShell>
    </div>
  );
};

export const FormsTabSection = ({
  tab,
  editable,
  sortable,
  children,
}: {
  tab: FormTab;
  editable: boolean;
  sortable: boolean;
  children: ReactNode;
}) => {
  const actions = editable ? <FormsTabActions tab={tab} /> : undefined;

  return sortable ? (
    <SortableTabSection tab={tab} actions={actions}>
      {children}
    </SortableTabSection>
  ) : (
    <TabShell tab={tab} actions={actions}>
      {children}
    </TabShell>
  );
};
