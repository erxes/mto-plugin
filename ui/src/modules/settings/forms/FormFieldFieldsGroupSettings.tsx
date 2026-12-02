import { closestCenter, DndContext, type DragEndEvent } from '@dnd-kit/core';
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { arrayMove, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { messageOf } from '@erxes/core-contract/client';
import { IconListDetails } from '@tabler/icons-react';
import { Empty, Spinner, useSortList } from 'erxes-ui';
import { useSetAtom } from 'jotai';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { RegistrationMembershipTypeId } from '@/contacts/useContacts.ts';
import { useSortSensors } from '~/hooks/useSortSensors.ts';
import { FormFieldArchiveDialog } from './FormFieldArchiveDialog.tsx';
import { FormFieldEditSheet } from './FormFieldEdit.tsx';
import { FormFieldGroupEditSheet } from './FormFieldGroupEdit.tsx';
import { FormFieldGroupLayoutSheet } from './FormFieldGroupLayoutSheet.tsx';
import { FormsArchivedSection } from './FormsArchivedSection.tsx';
import { FormsCommandBar } from './FormsCommandBar.tsx';
import { FormFieldTabEditSheet } from './FormFieldTabEdit.tsx';
import { FormsGroupSection } from './FormsGroupSection.tsx';
import { FormsTabSection } from './FormsTabSection.tsx';
import { groupOrderChange, tabOrderChange } from './reorder.ts';
import {
  activeFormFieldGroupState,
  activeFormFieldState,
  activeFormFieldTabState,
  activeLayoutGroupState,
  addFormFieldState,
  archiveTargetState,
  selectedFieldIdsState,
} from './states.ts';
import { type FormFields, useFields } from './useFields.ts';
import type { FormChange } from './formFieldChanges.ts';
import { useEditFormField } from './useFormFieldMutations.ts';

type FormTab = FormFields['tabs'][number];

const NoGroups = () => {
  const { t } = useTranslation('mto');

  return (
    <Empty>
      <Empty.Header>
        <Empty.Media variant="icon">
          <IconListDetails />
        </Empty.Media>
        <Empty.Title>{t('settings.forms.noGroups', 'This form has no questions')}</Empty.Title>
      </Empty.Header>
    </Empty>
  );
};

const SortableKeys = ({
  keys,
  titleOf,
  onMove,
  children,
}: {
  keys: string[];
  titleOf: (key: string) => string | undefined;
  onMove: (keys: string[]) => void;
  children: ReactNode;
}) => {
  const sensors = useSortSensors();
  const sortList = useSortList((id) => titleOf(String(id)) ?? String(id));

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;

    const from = keys.findIndex((key) => key === active.id);
    const to = keys.findIndex((key) => key === over.id);

    if (from === -1 || to === -1) return;

    onMove(arrayMove(keys, from, to));
  };

  return (
    <DndContext
      {...sortList}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis, restrictToParentElement]}
      onDragEnd={handleDragEnd}
      sensors={sensors}
    >
      <SortableContext items={keys} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
};

const useMovedKeys = <T extends { key: string; title: string }>(
  type: RegistrationMembershipTypeId,
  items: T[],
  change: (keys: string[]) => FormChange,
) => {
  const { mutate, isPending } = useEditFormField(type);
  const [moved, setMoved] = useState<string[]>();
  const keys = isPending && moved ? moved : items.map(({ key }) => key);

  return {
    keys,
    ordered: keys.flatMap((key) => items.filter((item) => item.key === key)),
    titleOf: (key: string) => items.find((item) => item.key === key)?.title,
    onMove: (next: string[]) => {
      setMoved(next);
      mutate(change(next));
    },
  };
};

const SortableGroups = ({
  tab,
  type,
  full,
}: {
  tab: FormTab;
  type: RegistrationMembershipTypeId;
  full: boolean;
}) => {
  const { ordered, ...sort } = useMovedKeys(type, tab.groups, (keys) =>
    groupOrderChange(tab.key, keys),
  );

  return (
    <SortableKeys {...sort}>
      {ordered.map((group) => (
        <FormsGroupSection key={group.key} group={group} full={full} sortable />
      ))}
    </SortableKeys>
  );
};

const TabGroups = ({
  tab,
  type,
  full,
}: {
  tab: FormTab;
  type: RegistrationMembershipTypeId;
  full: boolean;
}) =>
  tab.sortable ? (
    <SortableGroups tab={tab} type={type} full={full} />
  ) : (
    tab.groups.map((group) => <FormsGroupSection key={group.key} group={group} full={full} />)
  );

const FormTabs = ({ fields, type }: { fields: FormFields; type: RegistrationMembershipTypeId }) => {
  const sortable = fields.editable && fields.tabs.length > 1;
  const { ordered, ...sort } = useMovedKeys(type, fields.tabs, tabOrderChange);

  const sections = ordered.map((tab) => (
    <FormsTabSection key={tab.key} tab={tab} editable={fields.editable} sortable={sortable}>
      <TabGroups tab={tab} type={type} full={fields.full} />
    </FormsTabSection>
  ));

  return sortable ? <SortableKeys {...sort}>{sections}</SortableKeys> : sections;
};

export const FormFieldFieldsGroupSettings = ({ type }: { type: RegistrationMembershipTypeId }) => {
  const fields = useFields(type);
  const setActive = useSetAtom(activeFormFieldState);
  const setLayoutGroup = useSetAtom(activeLayoutGroupState);
  const setEditGroup = useSetAtom(activeFormFieldGroupState);
  const setEditTab = useSetAtom(activeFormFieldTabState);
  const setAdding = useSetAtom(addFormFieldState);
  const setSelected = useSetAtom(selectedFieldIdsState);
  const setArchiveTarget = useSetAtom(archiveTargetState);

  useEffect(
    () => () => {
      setActive(null);
      setLayoutGroup(null);
      setEditGroup(null);
      setEditTab(null);
      setAdding(null);
      setSelected({});
      setArchiveTarget(null);
    },
    [setActive, setLayoutGroup, setEditGroup, setEditTab, setAdding, setSelected, setArchiveTarget],
  );

  return (
    <>
      <FormFieldEditSheet type={type} fields={fields} />
      <FormFieldGroupLayoutSheet type={type} fields={fields} />
      <FormFieldGroupEditSheet type={type} fields={fields} />
      <FormFieldTabEditSheet type={type} fields={fields} />
      <FormFieldArchiveDialog type={type} />
      <div className="mx-auto my-3 flex max-w-4xl flex-col gap-2 px-3">
        {fields.error ? (
          <p className="py-12 text-center text-sm text-destructive-text">
            {messageOf(fields.error)}
          </p>
        ) : fields.loading ? (
          <Spinner area="lg" />
        ) : fields.tabs.length === 0 ? (
          <NoGroups />
        ) : (
          <>
            <FormTabs fields={fields} type={type} />
            <FormsArchivedSection type={type} fields={fields} />
          </>
        )}
      </div>
      <FormsCommandBar type={type} fields={fields} />
    </>
  );
};
