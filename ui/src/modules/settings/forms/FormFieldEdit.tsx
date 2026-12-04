import { Sheet } from 'erxes-ui';
import { useAtom } from 'jotai';
import type { RegistrationMembershipTypeId } from '@/contacts/useContacts.ts';
import { type Field, otherAnswerKey } from '@/registrationReview/forms/model.ts';
import { hasOptions } from './fieldTypes.ts';
import { branchKeys, customFieldChange } from './formFieldBranches.ts';
import { builtInChange, type FormChange } from './formFieldChanges.ts';
import { FormFieldForm } from './FormFieldForm.tsx';
import {
  customFieldOf,
  customValues,
  EMPTY_VALUES,
  type FormFieldOption,
  type FormFieldValues,
} from './formFieldSchema.ts';
import { activeFormFieldState } from './states.ts';
import {
  builtInField,
  builtInGroup,
  builtInLabels,
  editableGroups,
  type FormFieldRow,
  type FormFields,
  heldAnswers,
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

type Condition = Field['hideWhen'];

const optionsOf = (mn: Field | undefined, en: Field | undefined): FormFieldOption[] =>
  (mn?.options ?? []).map((option, index) => ({
    value: option.value,
    mn: option.label,
    en: en?.options?.[index]?.label ?? '',
    follow: [],
  }));

const logicOf = (showWhen: Condition, hideWhen: Condition): FormFieldValues['logic'] => {
  const condition = showWhen ?? hideWhen;

  return {
    action: showWhen ? 'show' : hideWhen ? 'hide' : 'always',
    key: condition?.key ?? '',
    value: condition ? String(condition.value) : '',
  };
};

const sameOptions = (next: FormFieldOption[], base: FormFieldOption[]) =>
  next.length === base.length &&
  next.every((option, index) => {
    const other = base[index];

    return (
      (option.value || option.mn.trim()) === other?.value &&
      option.mn.trim() === other.mn &&
      option.en.trim() === other.en
    );
  });

const conditionChange = (next: Condition, base: Condition) => {
  if (!next) return base ? null : undefined;

  return next.key === base?.key && next.value === base.value ? undefined : next;
};

const BuiltInEdit = ({ row, fields, loading, onSave, onCancel }: EditProps) => {
  const candidates = useLogicCandidates(fields, row.key);
  const change = fields.form.fields[row.changeKey];
  const base = builtInField(row, 'mn');
  const baseOptions = optionsOf(base, builtInField(row, 'en'));

  const optionsShown =
    !row.limited &&
    hasOptions(row.type) &&
    baseOptions.length > 0 &&
    !base?.location &&
    !base?.options?.some(({ fee }) => fee);

  const otherShown =
    optionsShown &&
    !builtInGroup(row, 'mn')?.fields.some(
      ({ key, otherOf }) => key === otherAnswerKey(row.key) && otherOf === undefined,
    );

  const showWhen = change?.showWhen === undefined ? base?.showWhen : change.showWhen;
  const hideWhen = change?.hideWhen === undefined ? base?.hideWhen : change.hideWhen;

  const submit = (values: FormFieldValues) => {
    const asked = customFieldOf(values, row.key, candidates);
    const logicShown = !row.limited && !base?.showWhen?.also;

    onSave(
      builtInChange(row, {
        mn: values.mn.trim(),
        en: values.en.trim(),
        required: values.required,
        hidden: !values.shown,
        options:
          optionsShown && !sameOptions(values.options, baseOptions) ? asked.options : undefined,
        showWhen: logicShown ? conditionChange(asked.showWhen, base?.showWhen) : undefined,
        hideWhen: logicShown ? conditionChange(asked.hideWhen, base?.hideWhen) : undefined,
        other: otherShown && values.other !== (base?.other ?? false) ? values.other : undefined,
      }),
    );
  };

  return (
    <FormFieldForm
      mode={{
        builtIn: {
          labels: builtInLabels(row),
          lock: row.lock,
          options: optionsShown,
          other: otherShown,
          logic: !row.limited && !base?.showWhen?.also,
          candidates,
          held: heldAnswers(fields, row.key),
        },
      }}
      description={row.label}
      defaultValues={{
        ...EMPTY_VALUES,
        mn: change?.label?.mn ?? '',
        en: change?.label?.en ?? '',
        required: row.required,
        shown: !row.hidden,
        type: row.type,
        options:
          change?.options?.map(({ value, label }) => ({
            value,
            mn: label.mn,
            en: label.en,
            follow: [],
          })) ?? baseOptions,
        other: change?.other ?? base?.other ?? false,
        logic: logicOf(showWhen ?? undefined, hideWhen ?? undefined),
      }}
      loading={loading}
      onSubmit={submit}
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
          held: heldAnswers(fields, row.key, branchKeys(fields.form, row.key)),
        },
      }}
      description={row.label}
      defaultValues={customValues(custom, fields.form.custom)}
      loading={loading}
      onSubmit={(values) => onSave(customFieldChange(values, row.key, candidates))}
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
