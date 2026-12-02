import { closestCenter, DndContext, type DragEndEvent } from '@dnd-kit/core';
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { arrayMove, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { messageOf } from '@erxes/core-contract/client';
import { IconListDetails } from '@tabler/icons-react';
import { Empty, Spinner, useSortList } from 'erxes-ui';
import { useSetAtom } from 'jotai';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { RegistrationMembershipTypeId } from '@/contacts/useContacts.ts';
import { useSortSensors } from '~/hooks/useSortSensors.ts';
import { FormFieldArchiveDialog } from './FormFieldArchiveDialog.tsx';
import { FormFieldEditSheet } from './FormFieldEdit.tsx';
import { FormFieldGroupEditSheet } from './FormFieldGroupEdit.tsx';
import { FormFieldGroupLayoutSheet } from './FormFieldGroupLayoutSheet.tsx';
import { FormsArchivedSection } from './FormsArchivedSection.tsx';
import { FormsCommandBar } from './FormsCommandBar.tsx';
import { FormsGroupSection } from './FormsGroupSection.tsx';
import { groupOrderChange } from './reorder.ts';
import {
  activeFormFieldGroupState,
  activeFormFieldState,
  activeLayoutGroupState,
  addFormFieldState,
  archiveTargetState,
  selectedFieldIdsState,
} from './states.ts';
import { type FormFields, useFields } from './useFields.ts';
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

const SortableGroups = ({
  tab,
  type,
  full,
}: {
  tab: FormTab;
  type: RegistrationMembershipTypeId;
  full: boolean;
}) => {
  const { mutate, isPending } = useEditFormField(type);
  const sensors = useSortSensors();
  const [moved, setMoved] = useState<string[]>();
  const keys = isPending && moved ? moved : tab.groups.map(({ key }) => key);
  const groups = keys.flatMap((key) => tab.groups.filter((group) => group.key === key));

  const sortList = useSortList(
    (id) => tab.groups.find((group) => group.key === id)?.title ?? String(id),
  );

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;

    const from = keys.findIndex((key) => key === active.id);
    const to = keys.findIndex((key) => key === over.id);

    if (from === -1 || to === -1) return;

    const next = arrayMove(keys, from, to);

    setMoved(next);
    mutate(groupOrderChange(tab.key, next));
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
        {groups.map((group) => (
          <FormsGroupSection key={group.key} group={group} full={full} sortable />
        ))}
      </SortableContext>
    </DndContext>
  );
};

const FormTabs = ({
  fields: { tabs, full },
  type,
}: {
  fields: FormFields;
  type: RegistrationMembershipTypeId;
}) =>
  tabs.map((tab) => (
    <section key={tab.key} className="flex flex-col gap-2 pt-2">
      <h2 className="text-sm font-semibold">{tab.title}</h2>
      {tab.sortable ? (
        <SortableGroups tab={tab} type={type} full={full} />
      ) : (
        tab.groups.map((group) => <FormsGroupSection key={group.key} group={group} full={full} />)
      )}
    </section>
  ));

export const FormFieldFieldsGroupSettings = ({ type }: { type: RegistrationMembershipTypeId }) => {
  const fields = useFields(type);
  const setActive = useSetAtom(activeFormFieldState);
  const setLayoutGroup = useSetAtom(activeLayoutGroupState);
  const setEditGroup = useSetAtom(activeFormFieldGroupState);
  const setAdding = useSetAtom(addFormFieldState);
  const setSelected = useSetAtom(selectedFieldIdsState);
  const setArchiveTarget = useSetAtom(archiveTargetState);

  useEffect(
    () => () => {
      setActive(null);
      setLayoutGroup(null);
      setEditGroup(null);
      setAdding(null);
      setSelected({});
      setArchiveTarget(null);
    },
    [setActive, setLayoutGroup, setEditGroup, setAdding, setSelected, setArchiveTarget],
  );

  return (
    <>
      <FormFieldEditSheet type={type} fields={fields} />
      <FormFieldGroupLayoutSheet type={type} fields={fields} />
      <FormFieldGroupEditSheet type={type} fields={fields} />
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
