import { IconPencil, IconPlus } from '@tabler/icons-react';
import { Button, Form, Input, Sheet, Spinner, Switch } from 'erxes-ui';
import type { ComponentProps } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { hasOptions } from './fieldTypes.ts';
import type { FormFieldFormApi } from './formFieldFormApi.ts';
import { FormFieldLogicField } from './FormFieldLogicField.tsx';
import { FormFieldOptionsField } from './FormFieldOptionsField.tsx';
import { type FormFieldValues, type LogicCandidate, useLabelRule } from './formFieldSchema.ts';
import { FormFieldGroupField, FormFieldTypeField } from './FormFieldTypeFields.tsx';

type BuiltInMode = {
  labels: { mn: string; en: string };
  lock: string | undefined;
  options: boolean;
  other: boolean;
  logic: boolean;
  candidates: LogicCandidate[];
  held: string[];
};

type CustomMode = {
  isEdit: boolean;
  groups: { key: string; label: string }[];
  candidates: LogicCandidate[];
  held: string[];
};

export type FormFieldMode = { builtIn: BuiltInMode } | { custom: CustomMode };

export const FormFieldLabelItem = ({
  input,
  label,
  required = false,
  placeholder,
  hint,
}: {
  input: ComponentProps<typeof Input>;
  label: string;
  required?: boolean;
  placeholder?: string;
  hint?: string;
}) => (
  <Form.Item>
    <Form.Label required={required}>{label}</Form.Label>
    <Form.Control>
      <Input {...input} placeholder={placeholder} />
    </Form.Control>
    {hint && <Form.Description>{hint}</Form.Description>}
    <Form.Message />
  </Form.Item>
);

const FormFieldLabels = ({ form, builtIn }: { form: FormFieldFormApi; builtIn?: BuiltInMode }) => {
  const { t } = useTranslation('mto');
  const rule = useLabelRule();

  return (
    <>
      <Form.Field
        control={form.control}
        name="mn"
        rules={rule(!builtIn)}
        render={({ field }) => (
          <FormFieldLabelItem
            input={field}
            label={t('settings.forms.labelMn', 'Mongolian label')}
            required={!builtIn}
            placeholder={builtIn?.labels.mn}
            hint={
              builtIn
                ? t('settings.forms.builtInMnHint', 'Leave empty to use the built-in label.')
                : undefined
            }
          />
        )}
      />
      <Form.Field
        control={form.control}
        name="en"
        rules={rule(false)}
        render={({ field }) => (
          <FormFieldLabelItem
            input={field}
            label={t('settings.forms.labelEn', 'English label')}
            placeholder={builtIn?.labels.en}
            hint={
              builtIn
                ? t(
                    'settings.forms.builtInEnHint',
                    'Leave empty to use the built-in label, or the Mongolian label above when it is filled in.',
                  )
                : t('settings.forms.customEnHint', 'Leave empty to show the Mongolian label.')
            }
          />
        )}
      />
    </>
  );
};

const FormFieldSwitchField = ({
  form,
  name,
  label,
  lock,
  hint,
}: {
  form: FormFieldFormApi;
  name: 'required' | 'shown' | 'other';
  label: string;
  lock?: string;
  hint?: string;
}) => (
  <Form.Field
    control={form.control}
    name={name}
    render={({ field }) => (
      <Form.Item orientation="horizontal" className="flex-auto flex-wrap">
        <Form.Label>{label}</Form.Label>
        <Form.Control>
          <Switch
            checked={field.value}
            onCheckedChange={field.onChange}
            disabled={lock !== undefined}
          />
        </Form.Control>
        {(lock ?? hint) && (
          <Form.Description className="mt-1.5 basis-full">{lock ?? hint}</Form.Description>
        )}
        <Form.Message />
      </Form.Item>
    )}
  />
);

const FormFieldOtherField = ({ form }: { form: FormFieldFormApi }) => {
  const { t } = useTranslation('mto');

  return (
    <FormFieldSwitchField
      form={form}
      name="other"
      label={t('settings.forms.other', 'Other answer')}
      hint={t(
        'settings.forms.otherHint',
        'Adds an Other option. Choosing it asks for the answer in a text box.',
      )}
    />
  );
};

const CustomFields = ({ form, custom }: { form: FormFieldFormApi; custom: CustomMode }) => {
  const { t } = useTranslation('mto');
  const type = useWatch({ control: form.control, name: 'type' });

  return (
    <>
      <FormFieldTypeField form={form} isEdit={custom.isEdit} />
      <FormFieldGroupField form={form} groups={custom.groups} />
      <FormFieldSwitchField
        form={form}
        name="required"
        label={t('settings.forms.required', 'Required')}
      />
      {hasOptions(type) && (
        <FormFieldOptionsField form={form} held={custom.held} branching={type === 'branching'} />
      )}
      {hasOptions(type) && <FormFieldOtherField form={form} />}
      <FormFieldLogicField form={form} candidates={custom.candidates} />
    </>
  );
};

const BuiltInFields = ({
  form,
  builtIn,
  shown,
}: {
  form: FormFieldFormApi;
  builtIn: BuiltInMode;
  shown: boolean;
}) => {
  const { t } = useTranslation('mto');

  return (
    <>
      <FormFieldSwitchField
        form={form}
        name="required"
        label={t('settings.forms.required', 'Required')}
      />
      <FormFieldSwitchField
        form={form}
        name="shown"
        label={t('settings.forms.shown', 'Shown')}
        lock={shown ? builtIn.lock : undefined}
      />
      {builtIn.options && <FormFieldOptionsField form={form} held={builtIn.held} />}
      {builtIn.other && <FormFieldOtherField form={form} />}
      {builtIn.logic && <FormFieldLogicField form={form} candidates={builtIn.candidates} />}
    </>
  );
};

export const FormFieldForm = ({
  mode,
  description,
  defaultValues,
  loading,
  onSubmit,
  onCancel,
}: {
  mode: FormFieldMode;
  description: string;
  defaultValues: FormFieldValues;
  loading: boolean;
  onSubmit: (values: FormFieldValues) => void;
  onCancel: () => void;
}) => {
  const { t } = useTranslation('mto');
  const form = useForm<FormFieldValues>({ defaultValues });
  const isEdit = 'builtIn' in mode || mode.custom.isEdit;

  return (
    <Form {...form}>
      <form
        className="flex h-full w-full flex-col"
        onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
        noValidate
      >
        <Sheet.Header>
          <Sheet.Title>
            {isEdit
              ? t('settings.forms.editQuestion', 'Edit question')
              : t('settings.forms.addQuestion', 'Add question')}
          </Sheet.Title>
          <Sheet.Description>{description}</Sheet.Description>
          <Sheet.Close />
        </Sheet.Header>
        <Sheet.Content>
          <div className="flex flex-col gap-5">
            <FormFieldLabels form={form} builtIn={'builtIn' in mode ? mode.builtIn : undefined} />
            {'builtIn' in mode ? (
              <BuiltInFields form={form} builtIn={mode.builtIn} shown={defaultValues.shown} />
            ) : (
              <CustomFields form={form} custom={mode.custom} />
            )}
          </div>
        </Sheet.Content>
        <Sheet.Footer>
          <Button type="button" variant="ghost" onClick={onCancel} disabled={loading}>
            {t('settings.forms.cancel', 'Cancel')}
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? <Spinner size="sm" /> : isEdit ? <IconPencil /> : <IconPlus />}
            {t('settings.forms.save', 'Save')}
          </Button>
        </Sheet.Footer>
      </form>
    </Form>
  );
};
