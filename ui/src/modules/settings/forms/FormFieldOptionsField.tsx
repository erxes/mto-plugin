import { IconPlus, IconTrash } from '@tabler/icons-react';
import { Button, Form, InfoCard, Input } from 'erxes-ui';
import { useFieldArray, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { OPTION_LIMIT } from './constants.ts';
import { FormFieldBranchesField } from './FormFieldBranchesField.tsx';
import type { FormFieldFormApi } from './formFieldFormApi.ts';
import { sharesValue, useLabelRule } from './formFieldSchema.ts';

const OptionRow = ({
  form,
  index,
  held,
  onRemove,
}: {
  form: FormFieldFormApi;
  index: number;
  held: boolean;
  onRemove: () => void;
}) => {
  const { t } = useTranslation('mto');
  const rule = useLabelRule();
  const required = rule(true);

  return (
    <div className="flex gap-2">
      <Form.Field
        control={form.control}
        name={`options.${index}.mn`}
        rules={{
          validate: (value, values) => {
            const issue = required.validate(value);

            if (issue !== true) return issue;

            return (
              !sharesValue(values.options, index) ||
              t('settings.forms.optionDuplicate', 'Another option already has this answer')
            );
          },
        }}
        render={({ field }) => (
          <Form.Item className="flex-1">
            {index === 0 && (
              <Form.Label required>{t('settings.forms.labelMn', 'Mongolian label')}</Form.Label>
            )}
            <Form.Control>
              <Input {...field} />
            </Form.Control>
            <Form.Message />
          </Form.Item>
        )}
      />
      <Form.Field
        control={form.control}
        name={`options.${index}.en`}
        rules={rule(false)}
        render={({ field }) => (
          <Form.Item className="flex-1">
            {index === 0 && <Form.Label>{t('settings.forms.labelEn', 'English label')}</Form.Label>}
            <Form.Control>
              <Input {...field} />
            </Form.Control>
            <Form.Message />
          </Form.Item>
        )}
      />
      <Button
        type="button"
        onClick={onRemove}
        variant="secondary"
        size="icon"
        className="mt-auto size-8"
        disabled={held}
        aria-label={t('settings.forms.removeOption', 'Remove option')}
        title={
          held
            ? t('settings.forms.optionHeld', "Another question's condition uses this option")
            : undefined
        }
      >
        <IconTrash />
      </Button>
    </div>
  );
};

export const FormFieldOptionsField = ({
  form,
  held,
  branching = false,
}: {
  form: FormFieldFormApi;
  held: string[];
  branching?: boolean;
}) => {
  const { t } = useTranslation('mto');

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'options',
    rules: {
      validate: (options) =>
        options.length > 0 || t('settings.forms.optionsRequired', 'Add at least one option'),
    },
  });

  const { errors } = useFormState({ control: form.control, name: 'options' });
  const full = fields.length >= OPTION_LIMIT;
  const error = errors.options?.root?.message;

  return (
    <InfoCard title={t('settings.forms.options', 'Options')}>
      <InfoCard.Content>
        <div className="flex flex-col gap-3">
          {fields.map((option, index) => (
            <div key={option.id} className="flex flex-col gap-2">
              <OptionRow
                form={form}
                index={index}
                held={option.value !== '' && held.includes(option.value)}
                onRemove={() => remove(index)}
              />
              {branching && <FormFieldBranchesField form={form} index={index} />}
            </div>
          ))}
          <Button
            type="button"
            variant="secondary"
            disabled={full}
            onClick={() => append({ value: '', mn: '', en: '', follow: [] })}
          >
            <IconPlus /> {t('settings.forms.addOption', 'Add option')}
          </Button>
          {full && (
            <p className="text-sm text-muted-foreground">
              {t('settings.forms.optionsLimit', 'A question can have at most {{limit}} options', {
                limit: OPTION_LIMIT,
              })}
            </p>
          )}
          {error && <p className="text-sm font-medium text-destructive-text">{error}</p>}
        </div>
      </InfoCard.Content>
    </InfoCard>
  );
};
