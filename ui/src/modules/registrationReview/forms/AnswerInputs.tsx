import { IconCircleCheckFilled } from '@tabler/icons-react';
import { Checkbox, Input, InputGroup, Switch, Textarea } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { Choice, MultipleChoice, RadioChoice, type AnswerControlState } from './AnswerChoices.tsx';
import { useAnswerOptions } from './useAnswerOptions.ts';
import {
  answerFor,
  answerList,
  answerText,
  fieldIssue,
  type Answers,
  type Field,
} from '@mto/api/forms/model.ts';

export const display = (value: unknown): string => {
  if (Array.isArray(value)) return value.map(display).filter(Boolean).join(', ');

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
    return String(value);

  if (value && typeof value === 'object' && 'name' in value) return answerText(value.name);

  return '';
};

const profileContactModes: Record<string, 'tel' | 'email' | 'url'> = {
  profilePhone: 'tel',
  profileEmail: 'email',
  profileWebsite: 'url',
};

const ProfileContactInput = ({
  id,
  inputMode,
  value,
  valid,
  onChange,
  control,
}: {
  id: string;
  inputMode: 'tel' | 'email' | 'url';
  value: string;
  valid: boolean;
  onChange: (value: string) => void;
  control: AnswerControlState;
}) => {
  const { t } = useTranslation('mto');

  return (
    <div className="rounded-sm border">
      <InputGroup>
        <InputGroup.Input
          id={id}
          {...control}
          inputMode={inputMode}
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
        {valid && (
          <InputGroup.Addon align="end">
            <span className="sr-only">{t('application.valid-answer', 'Valid')}</span>
            <IconCircleCheckFilled aria-hidden="true" className="size-3.5 text-success-text" />
          </InputGroup.Addon>
        )}
      </InputGroup>
    </div>
  );
};

const TextAnswerInput = ({
  id,
  field,
  value,
  answers,
  onChange,
  control,
}: {
  id: string;
  field: Field;
  value: unknown;
  answers: Answers;
  onChange: (value: unknown) => void;
  control: AnswerControlState;
}) => {
  const text = answerText(value);
  const profileContactMode = profileContactModes[field.key];

  if (field.kind === 'textarea' || field.key === 'profileAddress')
    return (
      <Textarea
        id={id}
        {...control}
        rows={field.key === 'profileAddress' ? 2 : 3}
        value={text}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    );

  if (profileContactMode)
    return (
      <ProfileContactInput
        id={id}
        inputMode={profileContactMode}
        value={text}
        valid={text.trim() !== '' && !fieldIssue(field, answers)}
        onChange={onChange}
        control={control}
      />
    );

  return (
    <Input
      id={id}
      {...control}
      type={field.kind === 'date' ? 'date' : 'text'}
      inputMode={
        /phone/i.test(field.key)
          ? 'tel'
          : /email/i.test(field.key)
            ? 'email'
            : /website/i.test(field.key)
              ? 'url'
              : undefined
      }
      variant="bordered"
      placeholder={field.key === 'profileCertificateNo' ? field.label : undefined}
      value={field.kind === 'date' ? text.slice(0, 10) : text || display(value)}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  );
};

export const AnswerInput = ({
  id,
  field,
  answers,
  onChange,
  control,
}: {
  id: string;
  field: Field;
  answers: Answers;
  onChange: (value: unknown) => void;
  control: AnswerControlState;
}) => {
  const { t } = useTranslation('mto');
  const value = answerFor(answers, field);
  const options = useAnswerOptions(field, answers);
  const text = answerText(value);
  const list = answerList(value);

  if (field.radio) {
    const boolean = field.kind === 'boolean';

    return (
      <RadioChoice
        id={id}
        selected={boolean && typeof value === 'boolean' ? String(value) : text || list[0] || ''}
        options={
          boolean
            ? [
                { value: 'true', label: t('yes', 'Yes') },
                { value: 'false', label: t('no', 'No') },
              ]
            : options
        }
        control={control}
        onChange={(next) =>
          onChange(boolean ? next === 'true' : field.kind === 'select' ? next : [next])
        }
      />
    );
  }

  if (field.kind === 'select')
    return (
      <Choice
        id={id}
        selected={text || list[0] || ''}
        options={options}
        control={control}
        onChange={onChange}
        location={field.location}
      />
    );

  if (field.key === 'profileIsActive')
    return <Switch id={id} {...control} checked={value !== false} onCheckedChange={onChange} />;

  if (field.kind === 'boolean')
    return <Checkbox id={id} {...control} checked={value === true} onCheckedChange={onChange} />;

  if (field.kind === 'multiselect' || field.kind === 'checkbox_group')
    return (
      <MultipleChoice
        id={id}
        control={control}
        options={options}
        selected={list}
        onChange={onChange}
      />
    );

  return (
    <TextAnswerInput
      id={id}
      field={field}
      value={value}
      answers={answers}
      onChange={onChange}
      control={control}
    />
  );
};
