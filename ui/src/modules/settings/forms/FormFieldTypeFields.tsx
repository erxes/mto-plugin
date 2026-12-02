import { Form, Select } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { FIELD_TYPE_ICONS, FIELD_TYPES, useFieldTypeLabels } from './fieldTypes.ts';
import type { FormFieldFormApi } from './formFieldFormApi.ts';

export const FormFieldTypeField = ({
  form,
  isEdit,
}: {
  form: FormFieldFormApi;
  isEdit: boolean;
}) => {
  const { t } = useTranslation('mto');
  const labels = useFieldTypeLabels();

  return (
    <Form.Field
      control={form.control}
      name="type"
      render={({ field }) => (
        <Form.Item className="flex-auto">
          <Form.Label required>{t('settings.forms.type', 'Type')}</Form.Label>
          <Select value={field.value} onValueChange={field.onChange} disabled={isEdit}>
            <Form.Control>
              <Select.Trigger>
                <Select.Value placeholder={t('settings.forms.selectType', 'Select type')} />
              </Select.Trigger>
            </Form.Control>
            <Select.Content>
              {FIELD_TYPES.map((type) => {
                const Icon = FIELD_TYPE_ICONS[type];

                return (
                  <Select.Item key={type} value={type}>
                    <div className="flex items-center gap-2">
                      <Icon className="size-4" />
                      {labels[type]}
                    </div>
                  </Select.Item>
                );
              })}
            </Select.Content>
          </Select>
          {isEdit && (
            <Form.Description>
              {t('settings.forms.typeFixed', 'The type cannot change after the question is added.')}
            </Form.Description>
          )}
          <Form.Message />
        </Form.Item>
      )}
    />
  );
};

export const FormFieldSelectItem = ({
  value,
  onChange,
  label,
  placeholder,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
  options: { key: string; label: string }[];
}) => (
  <Form.Item className="flex-auto">
    <Form.Label required>{label}</Form.Label>
    <Select value={value} onValueChange={onChange}>
      <Form.Control>
        <Select.Trigger>
          <Select.Value placeholder={placeholder} />
        </Select.Trigger>
      </Form.Control>
      <Select.Content>
        {options.map((option) => (
          <Select.Item key={option.key} value={option.key}>
            {option.label}
          </Select.Item>
        ))}
      </Select.Content>
    </Select>
    <Form.Message />
  </Form.Item>
);

export const FormFieldGroupField = ({
  form,
  groups,
}: {
  form: FormFieldFormApi;
  groups: { key: string; label: string }[];
}) => {
  const { t } = useTranslation('mto');

  return (
    <Form.Field
      control={form.control}
      name="group"
      rules={{
        validate: (value) =>
          groups.some(({ key }) => key === value) ||
          t('settings.forms.groupRequired', 'Choose a group'),
      }}
      render={({ field }) => (
        <FormFieldSelectItem
          value={field.value}
          onChange={field.onChange}
          label={t('settings.forms.group', 'Group')}
          placeholder={t('settings.forms.selectGroup', 'Select group')}
          options={groups}
        />
      )}
    />
  );
};
