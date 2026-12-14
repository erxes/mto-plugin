import { Checkbox, Label, RadioGroup, Select } from 'erxes-ui';
import type { AriaAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import type { Field, Option } from '@mto/api/forms/model.ts';

const blank = 'mto:no-answer';

export type AnswerControlState = Pick<
  AriaAttributes,
  'aria-labelledby' | 'aria-describedby' | 'aria-invalid' | 'aria-required'
>;

type ChoiceProps = {
  id: string;
  selected: string;
  options: Option[];
  onChange: (value: string) => void;
  control: AnswerControlState;
};

const choicesWithSelected = (options: Option[], selected: string) =>
  selected && !options.some(({ value }) => value === selected)
    ? [{ value: selected, label: selected }, ...options]
    : options;

export const Choice = ({
  id,
  selected,
  options,
  onChange,
  control,
  location,
}: ChoiceProps & { location?: Field['location'] }) => {
  const { t } = useTranslation('mto');
  const choices = choicesWithSelected(options, selected);

  const parentPrompt =
    location === 'district'
      ? t('application.choose-city-first', 'Choose a city or aimag first')
      : location === 'khoroo'
        ? t('application.choose-district-first', 'Choose a district or soum first')
        : undefined;

  const waiting = !choices.length && Boolean(parentPrompt);
  const placeholder = waiting ? parentPrompt : t('application.choose-answer', 'Choose an answer');

  return (
    <Select
      disabled={waiting}
      value={selected || blank}
      onValueChange={(value) => onChange(value === blank ? '' : value)}
    >
      <Select.Trigger id={id} variant="bordered" {...control}>
        <Select.Value placeholder={placeholder} />
      </Select.Trigger>
      <Select.Content>
        <Select.Item value={blank}>{placeholder}</Select.Item>
        {choices.map(({ value, label }) => (
          <Select.Item key={value} value={value} className="h-auto whitespace-normal">
            {label}
          </Select.Item>
        ))}
      </Select.Content>
    </Select>
  );
};

export const RadioChoice = ({ id, selected, options, onChange, control }: ChoiceProps) => {
  const choices = choicesWithSelected(options, selected);
  const stacked = choices.some(({ label }) => label.length > 30);

  return (
    <div className="min-w-0 rounded-md border p-3">
      <RadioGroup
        id={id}
        {...control}
        value={selected}
        onValueChange={onChange}
        className={stacked ? 'min-w-0' : 'flex min-w-0 flex-wrap'}
      >
        {choices.map(({ value, label }, index) => (
          <div key={value} className="flex min-w-0 items-start gap-2">
            <RadioGroup.Item id={`${id}-${index}`} value={value} className="mt-0.5 shrink-0" />
            <Label htmlFor={`${id}-${index}`} variant="plain" className="wrap-break-word">
              {label}
            </Label>
          </div>
        ))}
      </RadioGroup>
    </div>
  );
};

export const MultipleChoice = ({
  id,
  options,
  selected,
  onChange,
  control,
}: {
  id: string;
  options: Option[];
  selected: string[];
  onChange: (values: string[]) => void;
  control: AnswerControlState;
}) => (
  <fieldset
    id={id}
    className="space-y-2"
    aria-labelledby={control['aria-labelledby']}
    aria-describedby={control['aria-describedby']}
    aria-invalid={control['aria-invalid']}
  >
    {options.map((option) => (
      <label key={option.value} className="flex items-start gap-2 text-xs">
        <Checkbox
          checked={selected.includes(option.value)}
          onCheckedChange={(checked) =>
            onChange(
              checked
                ? [...selected, option.value]
                : selected.filter((item) => item !== option.value),
            )
          }
        />
        <span>{option.label}</span>
      </label>
    ))}
  </fieldset>
);
