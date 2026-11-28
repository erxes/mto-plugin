import { Sheet } from 'erxes-ui';
import { useAtom } from 'jotai';
import type { RegistrationMembershipTypeId } from '@/contacts/useContacts.ts';
import { builtInChange, customChange, type FormChange } from './formFieldChanges.ts';
import { FormFieldForm } from './FormFieldForm.tsx';
import { customFieldOf, customValues, EMPTY_VALUES, heldOptions } from './formFieldSchema.ts';
import { activeFormFieldState } from './states.ts';
import {
  builtInLabels,
  editableGroups,
  type FormFieldRow,
  type FormFields,
  useLogicCandidates,
} from './useFields.ts';
import { useEditFormField } from './useFormFieldMutations.ts';

type EditProps = {
  row: FormFieldRow;
  fields: FormFields;
  loading: boolean;
  onSave: (change: FormChange) => void;
  onCancel: () => void;
};

const BuiltInEdit = ({ row, fields, loading, onSave, onCancel }: EditProps) => {
  const label = fields.form.fields[row.key]?.label;

  return (
    <FormFieldForm
      mode={{ builtIn: { labels: builtInLabels(row), lock: row.lock } }}
      description={row.label}
      defaultValues={{
        ...EMPTY_VALUES,
        mn: label?.mn ?? '',
        en: label?.en ?? '',
        required: row.required,
        shown: !row.hidden,
      }}
      loading={loading}
      onSubmit={({ mn, en, required, shown }) =>
        onSave(builtInChange(row, { mn: mn.trim(), en: en.trim(), required, hidden: !shown }))
      }
      onCancel={onCancel}
    />
  );
};

const CustomEdit = ({ row, fields, loading, onSave, onCancel }: EditProps) => {
  const candidates = useLogicCandidates(fields, row.key);
  const custom = fields.form.custom.find(({ key }) => key === row.key);

  if (!custom) return null;

  return (
    <FormFieldForm
      mode={{
        custom: {
          isEdit: true,
          groups: editableGroups(fields),
          candidates,
          held: heldOptions(fields.form, row.key),
        },
      }}
      description={row.label}
      defaultValues={customValues(custom)}
      loading={loading}
      onSubmit={(values) => onSave(customChange(customFieldOf(values, row.key, candidates)))}
      onCancel={onCancel}
    />
  );
};

const FormFieldEdit = (props: EditProps) =>
  props.row.custom ? <CustomEdit {...props} /> : <BuiltInEdit {...props} />;

export const FormFieldEditSheet = ({
  type,
  fields,
}: {
  type: RegistrationMembershipTypeId;
  fields: FormFields;
}) => {
  const [active, setActive] = useAtom(activeFormFieldState);
  const { mutate, isPending } = useEditFormField(type);
  const close = () => setActive(null);

  const row = fields.tabs
    .flatMap(({ groups }) => groups)
    .flatMap(({ rows }) => rows)
    .find(({ id, editable }) => editable && id === active);

  return (
    <Sheet
      open={!!row}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Sheet.View size="lg">
        {row && (
          <FormFieldEdit
            key={row.id}
            row={row}
            fields={fields}
            loading={isPending}
            onSave={(change) => mutate(change, { onSuccess: close })}
            onCancel={close}
          />
        )}
      </Sheet.View>
    </Sheet>
  );
};
