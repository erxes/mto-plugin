import { IconPencil, IconPlus } from '@tabler/icons-react';
import { Button, Form, Sheet, Spinner } from 'erxes-ui';
import { type UseFormReturn, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { FormFieldLabelItem } from './FormFieldForm.tsx';
import { useLabelRule } from './formFieldSchema.ts';
import { FormFieldSelectItem } from './FormFieldTypeFields.tsx';

export type FormFieldGroupValues = { mn: string; en: string; tab: string };

type GroupFormApi = UseFormReturn<FormFieldGroupValues>;

type BuiltInMode = { labels: { mn: string; en: string } };

export type FormFieldGroupMode =
  | { builtIn: BuiltInMode }
  | { custom: { isEdit: boolean; tabs: { key: string; label: string }[] } };

const FormFieldGroupLabels = ({ form, builtIn }: { form: GroupFormApi; builtIn?: BuiltInMode }) => {
  const { t } = useTranslation('mto');
  const rule = useLabelRule();
  const builtInHint = t('settings.forms.builtInGroupHint', 'Leave empty to use the built-in name.');

  return (
    <>
      <Form.Field
        control={form.control}
        name="mn"
        rules={rule(!builtIn)}
        render={({ field }) => (
          <FormFieldLabelItem
            input={field}
            label={t('settings.forms.groupNameMn', 'Mongolian name')}
            required={!builtIn}
            placeholder={builtIn?.labels.mn}
            hint={builtIn ? builtInHint : undefined}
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
            label={t('settings.forms.groupNameEn', 'English name')}
            placeholder={builtIn?.labels.en}
            hint={
              builtIn
                ? builtInHint
                : t('settings.forms.customGroupEnHint', 'Leave empty to show the Mongolian name.')
            }
          />
        )}
      />
    </>
  );
};

const FormFieldGroupTabField = ({
  form,
  tabs,
}: {
  form: GroupFormApi;
  tabs: { key: string; label: string }[];
}) => {
  const { t } = useTranslation('mto');

  return (
    <Form.Field
      control={form.control}
      name="tab"
      rules={{
        validate: (value) =>
          tabs.some(({ key }) => key === value) || t('settings.forms.tabRequired', 'Choose a tab'),
      }}
      render={({ field }) => (
        <FormFieldSelectItem
          value={field.value}
          onChange={field.onChange}
          label={t('settings.forms.tab', 'Tab')}
          placeholder={t('settings.forms.selectTab', 'Select tab')}
          options={tabs}
        />
      )}
    />
  );
};

export const FormFieldGroupForm = ({
  mode,
  title,
  description,
  defaultValues,
  loading,
  onSubmit,
  onCancel,
}: {
  mode: FormFieldGroupMode;
  title?: string;
  description: string;
  defaultValues: FormFieldGroupValues;
  loading: boolean;
  onSubmit: (values: FormFieldGroupValues) => void;
  onCancel: () => void;
}) => {
  const { t } = useTranslation('mto');
  const form = useForm<FormFieldGroupValues>({ defaultValues });
  const builtIn = 'builtIn' in mode ? mode.builtIn : undefined;
  const adding = 'custom' in mode && !mode.custom.isEdit ? mode.custom : undefined;
  const tabs = 'custom' in mode ? mode.custom.tabs : [];

  return (
    <Form {...form}>
      <form
        className="flex h-full w-full flex-col"
        onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
        noValidate
      >
        <Sheet.Header>
          <Sheet.Title>
            {title ??
              (adding
                ? t('settings.forms.addGroup', 'Add group')
                : t('settings.forms.editGroup', 'Edit group'))}
          </Sheet.Title>
          <Sheet.Description>{description}</Sheet.Description>
          <Sheet.Close />
        </Sheet.Header>
        <Sheet.Content>
          <div className="flex flex-col gap-5">
            <FormFieldGroupLabels form={form} builtIn={builtIn} />
            {tabs.length > 0 && <FormFieldGroupTabField form={form} tabs={tabs} />}
          </div>
        </Sheet.Content>
        <Sheet.Footer>
          <Button type="button" variant="ghost" onClick={onCancel} disabled={loading}>
            {t('settings.forms.cancel', 'Cancel')}
          </Button>
          <Button type="submit" disabled={loading}>
            {loading ? <Spinner size="sm" /> : adding ? <IconPlus /> : <IconPencil />}
            {t('settings.forms.save', 'Save')}
          </Button>
        </Sheet.Footer>
      </form>
    </Form>
  );
};
