import { cn, Label } from 'erxes-ui';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnswerControlState } from './AnswerChoices.tsx';
import { AnswerInput, display } from './AnswerInputs.tsx';
import { useAnswerOptions } from './useAnswerOptions.ts';
import { AttachmentField } from './AttachmentField.tsx';
import type { ControlMedia } from './media.ts';
import {
  answerFor,
  answerList,
  fieldIssue,
  fieldShown,
  isAttachment,
  withAnswer,
  type Answers,
  type EditAnswers,
  type Field,
} from '@mto/api/forms/model.ts';

const AnswerValue = ({
  field,
  answers,
  media,
}: {
  field: Field;
  answers: Answers;
  media?: ControlMedia;
}) => {
  const { t } = useTranslation('mto');
  const value = answerFor(answers, field);
  const options = useAnswerOptions(field, answers);

  const title = (item: string) => options.find((option) => option.value === item)?.label ?? item;

  if (isAttachment(field))
    return <AttachmentField field={field} id="" value={value} media={media} />;

  if (field.key === 'profileIsActive' || typeof value === 'boolean')
    return <span>{value === false ? t('no', 'No') : t('yes', 'Yes')}</span>;

  const text = Array.isArray(value)
    ? answerList(value).map(title).join(', ')
    : title(display(value));

  return <span className="wrap-break-word whitespace-pre-wrap">{text || '—'}</span>;
};

const useAnswerError = (issue: ReturnType<typeof fieldIssue>) => {
  const { t } = useTranslation('mto');

  switch (issue) {
    case 'phone':
      return t('application.invalid-phone', 'Enter an eight-digit phone number');
    case 'email':
      return t('application.invalid-email', 'Enter a valid email address');
    case 'website':
      return t('application.invalid-website', 'Enter a valid website address');
    case 'required':
      return t('application.answer-required', 'Enter an answer');
    default:
      return undefined;
  }
};

type AnswerFieldProps = {
  field: Field;
  answers: Answers;
  previous?: Answers;
  onChange?: EditAnswers;
  media?: ControlMedia;
  validate: boolean;
  wide: boolean;
  subduedLabel?: boolean;
};

const EditableAnswer = ({
  field,
  answers,
  onChange,
  media,
  previous,
  validate,
  wide,
  subduedLabel,
}: AnswerFieldProps & { onChange: EditAnswers }) => {
  const id = useId();
  const labelId = `${id}-label`;
  const message = useAnswerError(validate ? fieldIssue(field, answers, previous) : undefined);
  const errorId = message ? `${id}-error` : undefined;
  const invalid = message ? true : undefined;
  const change = (value: unknown) => onChange((current) => withAnswer(current, field, value));

  const control: AnswerControlState = {
    'aria-labelledby': labelId,
    'aria-describedby': errorId,
    'aria-invalid': invalid,
    'aria-required': field.required || undefined,
  };

  return (
    <div
      className={cn(
        'grid min-w-0 content-start gap-2',
        wide && '@lg:col-span-2',
        field.key === 'profileIsActive' && 'flex flex-row-reverse items-center justify-end gap-3',
      )}
    >
      <Label
        id={labelId}
        htmlFor={id}
        variant={subduedLabel ? 'default' : 'plain'}
        className="block min-w-0 wrap-break-word"
      >
        {field.label}
        {field.required && (
          <span className="ml-0.5 text-destructive-text" aria-hidden="true">
            *
          </span>
        )}
      </Label>
      {isAttachment(field) ? (
        <AttachmentField
          id={id}
          field={field}
          value={answerFor(answers, field)}
          media={media}
          onChange={change}
          descriptionId={errorId ? `${labelId} ${errorId}` : labelId}
          invalid={invalid}
        />
      ) : (
        <AnswerInput id={id} field={field} answers={answers} onChange={change} control={control} />
      )}
      {message && (
        <p id={errorId} role="alert" className="text-xs text-destructive-text">
          {message}
        </p>
      )}
    </div>
  );
};

export const AnswerField = (props: AnswerFieldProps) => {
  const { field, answers, media, onChange, wide } = props;

  if (!fieldShown(field, answers)) return null;

  if (onChange && !field.readOnly) return <EditableAnswer {...props} onChange={onChange} />;

  return (
    <dl className={cn('min-w-0 space-y-1.5', wide && '@lg:col-span-2')}>
      <dt className="wrap-break-word text-sm font-medium">{field.label}</dt>
      <dd className="min-w-0 text-sm text-muted-foreground">
        <AnswerValue field={field} answers={answers} media={media} />
      </dd>
    </dl>
  );
};
