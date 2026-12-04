import { IconPlus, IconTrash } from '@tabler/icons-react';
import { Button, Form, Input, Select, Switch } from 'erxes-ui';
import { useFieldArray, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { OPTION_LIMIT } from './constants.ts';
import { FIELD_TYPE_ICONS, FOLLOW_UP_TYPES, hasOptions, useFieldTypeLabels } from './fieldTypes.ts';
import type { FormFieldFormApi } from './formFieldFormApi.ts';
import { EMPTY_VALUES, sharesValue, useLabelRule } from './formFieldSchema.ts';

type FollowUpPath = `options.${number}.follow.${number}`;

const LabelInput = ({
  form,
  name,
  label,
  required,
  validate,
}: {
  form: FormFieldFormApi;
  name: `${FollowUpPath}.${'mn' | 'en'}` | `${FollowUpPath}.options.${number}.${'mn' | 'en'}`;
  label?: string;
  required: boolean;
  validate?: (value: string) => string | true;
}) => {
  const rule = useLabelRule()(required);

  return (
    <Form.Field
      control={form.control}
      name={name}
      rules={{
        validate: (value) => {
          const issue = rule.validate(value);

          return issue === true && validate ? validate(value) : issue;
        },
      }}
      render={({ field }) => (
        <Form.Item className="flex-1">
          {label && <Form.Label required={required}>{label}</Form.Label>}
          <Form.Control>
            <Input {...field} />
          </Form.Control>
          <Form.Message />
        </Form.Item>
      )}
    />
  );
};

const FollowUpOptions = ({ form, path }: { form: FormFieldFormApi; path: FollowUpPath }) => {
  const { t } = useTranslation('mto');

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: `${path}.options`,
    rules: {
      validate: (options) =>
        options.length > 0 || t('settings.forms.optionsRequired', 'Add at least one option'),
    },
  });

  const duplicate = t('settings.forms.optionDuplicate', 'Another option already has this answer');

  return (
    <div className="flex flex-col gap-2">
      {fields.map((option, index) => (
        <div key={option.id} className="flex gap-2">
          <LabelInput
            form={form}
            name={`${path}.options.${index}.mn`}
            label={index === 0 ? t('settings.forms.options', 'Options') : undefined}
            required
            validate={() => !sharesValue(form.getValues(`${path}.options`), index) || duplicate}
          />
          <LabelInput
            form={form}
            name={`${path}.options.${index}.en`}
            label={index === 0 ? t('settings.forms.labelEn', 'English label') : undefined}
            required={false}
          />
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="mt-auto size-8"
            aria-label={t('settings.forms.removeOption', 'Remove option')}
            onClick={() => remove(index)}
          >
            <IconTrash />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="ghost"
        disabled={fields.length >= OPTION_LIMIT}
        onClick={() => append({ value: '', mn: '', en: '' })}
      >
        <IconPlus /> {t('settings.forms.addOption', 'Add option')}
      </Button>
    </div>
  );
};

const FollowUpType = ({ form, path }: { form: FormFieldFormApi; path: FollowUpPath }) => {
  const { t } = useTranslation('mto');
  const labels = useFieldTypeLabels();
  const saved = useWatch({ control: form.control, name: `${path}.key` }) !== '';

  return (
    <Form.Field
      control={form.control}
      name={`${path}.type`}
      render={({ field }) => (
        <Form.Item className="flex-1">
          <Form.Label required>{t('settings.forms.type', 'Type')}</Form.Label>
          <Select value={field.value} onValueChange={field.onChange} disabled={saved}>
            <Form.Control>
              <Select.Trigger>
                <Select.Value />
              </Select.Trigger>
            </Form.Control>
            <Select.Content>
              {(saved ? [field.value] : FOLLOW_UP_TYPES).map((type) => {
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
        </Form.Item>
      )}
    />
  );
};

const FollowUp = ({
  form,
  path,
  onRemove,
}: {
  form: FormFieldFormApi;
  path: FollowUpPath;
  onRemove: () => void;
}) => {
  const { t } = useTranslation('mto');
  const type = useWatch({ control: form.control, name: `${path}.type` });

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-background p-3">
      <div className="flex gap-2">
        <LabelInput
          form={form}
          name={`${path}.mn`}
          label={t('settings.forms.labelMn', 'Mongolian label')}
          required
        />
        <LabelInput
          form={form}
          name={`${path}.en`}
          label={t('settings.forms.labelEn', 'English label')}
          required={false}
        />
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className="mt-auto size-8"
          aria-label={t('settings.forms.removeFollowUp', 'Remove follow-up question')}
          onClick={onRemove}
        >
          <IconTrash />
        </Button>
      </div>
      <div className="flex items-end gap-4">
        <FollowUpType form={form} path={path} />
        <Form.Field
          control={form.control}
          name={`${path}.required`}
          render={({ field }) => (
            <Form.Item orientation="horizontal" className="h-8">
              <Form.Label>{t('settings.forms.required', 'Required')}</Form.Label>
              <Form.Control>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </Form.Control>
            </Form.Item>
          )}
        />
      </div>
      {hasOptions(type) && type !== 'branching' && <FollowUpOptions form={form} path={path} />}
      {type === 'branching' && (
        <p className="text-sm text-muted-foreground">
          {t('settings.forms.branchingNested', 'Edit its own branches from its row in the list.')}
        </p>
      )}
    </div>
  );
};

export const FormFieldBranchesField = ({
  form,
  index,
}: {
  form: FormFieldFormApi;
  index: number;
}) => {
  const { t } = useTranslation('mto');

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: `options.${index}.follow`,
  });

  return (
    <div className="ml-4 flex flex-col gap-2 border-l pl-3">
      {fields.map((follow, position) => (
        <FollowUp
          key={follow.id}
          form={form}
          path={`options.${index}.follow.${position}`}
          onRemove={() => remove(position)}
        />
      ))}
      <Button
        type="button"
        variant="ghost"
        className="self-start"
        onClick={() =>
          append({
            key: '',
            mn: '',
            en: '',
            type: EMPTY_VALUES.type,
            required: false,
            options: [],
          })
        }
      >
        <IconPlus /> {t('settings.forms.addFollowUp', 'Question for this answer')}
      </Button>
    </div>
  );
};
