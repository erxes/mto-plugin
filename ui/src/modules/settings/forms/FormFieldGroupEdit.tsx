import { Sheet } from 'erxes-ui';
import { useAtom } from 'jotai';
import type { RegistrationMembershipTypeId } from '@/contacts/useContacts.ts';
import { customGroupChange, groupChange } from './formFieldChanges.ts';
import { FormFieldGroupForm, type FormFieldGroupValues } from './FormFieldGroupForm.tsx';
import { activeFormFieldGroupState } from './states.ts';
import { builtInGroupTitles, type FormFieldGroup, type FormFields } from './useFields.ts';
import { useEditFormField } from './useFormFieldMutations.ts';

type EditProps = {
  type: RegistrationMembershipTypeId;
  group: FormFieldGroup;
  fields: FormFields;
  loading: boolean;
  onSave: (values: FormFieldGroupValues) => void;
  onCancel: () => void;
};

const FormFieldGroupEdit = ({ type, group, fields, loading, onSave, onCancel }: EditProps) => {
  const custom = fields.form.customGroups?.find(({ key }) => key === group.key);
  const label = custom?.label ?? fields.form.groups?.[group.key]?.label;

  return (
    <FormFieldGroupForm
      mode={
        custom
          ? {
              custom: {
                isEdit: true,
                tabs: fields.tabs
                  .filter(({ groupable }) => groupable)
                  .map(({ key, title }) => ({ key, label: title })),
              },
            }
          : { builtIn: { labels: builtInGroupTitles(type, group.key) } }
      }
      description={group.path}
      defaultValues={{ mn: label?.mn ?? '', en: label?.en ?? '', tab: group.tab }}
      loading={loading}
      onSubmit={onSave}
      onCancel={onCancel}
    />
  );
};

export const FormFieldGroupEditSheet = ({
  type,
  fields,
}: {
  type: RegistrationMembershipTypeId;
  fields: FormFields;
}) => {
  const [active, setActive] = useAtom(activeFormFieldGroupState);
  const { mutate, isPending } = useEditFormField(type);
  const close = () => setActive(null);

  const group = fields.tabs
    .flatMap(({ groups }) => groups)
    .find(({ key, editable }) => editable && key === active);

  const save = ({ mn, en, tab }: FormFieldGroupValues) => {
    if (!group) return;

    const label = { mn: mn.trim(), en: en.trim() };

    mutate(
      group.custom
        ? customGroupChange({ key: group.key, tab, label })
        : groupChange(group.key, label),
      { onSuccess: close },
    );
  };

  return (
    <Sheet
      open={!!group}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Sheet.View>
        {group && (
          <FormFieldGroupEdit
            key={group.key}
            type={type}
            group={group}
            fields={fields}
            loading={isPending}
            onSave={save}
            onCancel={close}
          />
        )}
      </Sheet.View>
    </Sheet>
  );
};
