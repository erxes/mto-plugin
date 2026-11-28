import { Form, Select } from 'erxes-ui';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { FormFieldFormApi } from './formFieldFormApi.ts';
import type { LogicCandidate } from './formFieldSchema.ts';

const LogicSelect = ({
  form,
  name,
  label,
  placeholder,
  message,
  choices,
  disabled,
  onPicked,
}: {
  form: FormFieldFormApi;
  name: 'logic.key' | 'logic.value';
  label: string;
  placeholder: string;
  message: string;
  choices: { value: string; label: string }[];
  disabled?: boolean;
  onPicked?: () => void;
}) => (
  <Form.Field
    control={form.control}
    name={name}
    rules={{ validate: (value) => choices.some((choice) => choice.value === value) || message }}
    render={({ field }) => (
      <Form.Item>
        <Form.Label required>{label}</Form.Label>
        <Select
          value={choices.some((choice) => choice.value === field.value) ? field.value : ''}
          onValueChange={(value) => {
            field.onChange(value);
            onPicked?.();
          }}
          disabled={disabled}
        >
          <Form.Control>
            <Select.Trigger>
              <Select.Value placeholder={placeholder} />
            </Select.Trigger>
          </Form.Control>
          <Select.Content>
            {choices.map((choice) => (
              <Select.Item key={choice.value} value={choice.value}>
                {choice.label}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
        <Form.Message />
      </Form.Item>
    )}
  />
);

const LogicRule = ({
  form,
  candidates,
}: {
  form: FormFieldFormApi;
  candidates: LogicCandidate[];
}) => {
  const { t } = useTranslation('mto');
  const key = useWatch({ control: form.control, name: 'logic.key' });
  const candidate = candidates.find((item) => item.key === key);

  return (
    <>
      <LogicSelect
        form={form}
        name="logic.key"
        label={t('settings.forms.logicQuestion', 'Question')}
        placeholder={t('settings.forms.selectQuestion', 'Select question')}
        message={t('settings.forms.logicQuestionRequired', 'Choose the question it depends on')}
        choices={candidates.map((item) => ({ value: item.key, label: item.label }))}
        onPicked={() => form.setValue('logic.value', '', { shouldDirty: true })}
      />
      <LogicSelect
        form={form}
        name="logic.value"
        label={t('settings.forms.logicAnswer', 'Answer')}
        placeholder={t('settings.forms.selectAnswer', 'Select answer')}
        message={t('settings.forms.logicAnswerRequired', 'Choose the answer')}
        choices={candidate?.answers ?? []}
        disabled={!candidate}
      />
    </>
  );
};

export const FormFieldLogicField = ({
  form,
  candidates,
}: {
  form: FormFieldFormApi;
  candidates: LogicCandidate[];
}) => {
  const { t } = useTranslation('mto');
  const action = useWatch({ control: form.control, name: 'logic.action' });

  return (
    <>
      <Form.Item className="flex-auto">
        <Form.Label>{t('settings.forms.logic', 'Condition')}</Form.Label>
        <Select
          value={action}
          onValueChange={(value) => form.setValue('logic.action', value, { shouldDirty: true })}
        >
          <Select.Trigger aria-label={t('settings.forms.logic', 'Condition')}>
            <Select.Value />
          </Select.Trigger>
          <Select.Content>
            <Select.Item value="always">
              {t('settings.forms.logicAlways', 'Always shown')}
            </Select.Item>
            <Select.Item value="show">
              {t('settings.forms.logicShow', 'Shown only when…')}
            </Select.Item>
            <Select.Item value="hide">{t('settings.forms.logicHide', 'Hidden when…')}</Select.Item>
          </Select.Content>
        </Select>
        <Form.Description>
          {t(
            'settings.forms.logicHint',
            "Show or hide this question by another question's answer. Without a condition it always shows.",
          )}
        </Form.Description>
      </Form.Item>
      {action !== 'always' && <LogicRule form={form} candidates={candidates} />}
    </>
  );
};
