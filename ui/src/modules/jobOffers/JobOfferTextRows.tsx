import type { Icon } from '@tabler/icons-react';
import { Input, PanelField, PanelFormRow, Textarea } from 'erxes-ui';
import { useId } from 'react';
import type { JobOffer } from './useJobOffers.ts';

export const TextRow = ({
  name,
  label,
  icon,
  value,
  type,
  maxLength,
  required,
  hint,
  pattern,
  error,
  readOnly,
}: {
  name: keyof JobOffer;
  label: string;
  icon: Icon;
  value?: number | string | null;
  type?: 'text' | 'date' | 'number' | 'email' | 'tel';
  maxLength?: number;
  required?: boolean;
  hint?: string;
  pattern?: string;
  error?: string;
  readOnly?: boolean;
}) => {
  const id = useId();

  if (readOnly)
    return (
      <PanelField label={label} icon={icon}>
        {value}
      </PanelField>
    );

  return (
    <PanelFormRow
      label={label}
      icon={icon}
      required={required}
      hint={hint}
      error={error}
      htmlFor={id}
    >
      <Input
        id={id}
        name={name}
        type={type}
        defaultValue={value ?? ''}
        maxLength={maxLength}
        required={required}
        pattern={pattern}
        min={type === 'number' ? 0 : undefined}
        step={type === 'number' ? 'any' : undefined}
        variant="bordered"
      />
    </PanelFormRow>
  );
};

export const LongTextRow = ({
  name,
  label,
  icon,
  value,
  maxLength,
  hint,
  readOnly,
}: {
  name: keyof JobOffer;
  label: string;
  icon: Icon;
  value?: string;
  maxLength?: number;
  hint?: string;
  readOnly?: boolean;
}) => {
  const id = useId();

  if (readOnly)
    return (
      <PanelField label={label} icon={icon} cell={false}>
        <p className="whitespace-pre-wrap break-words">{value}</p>
      </PanelField>
    );

  return (
    <PanelFormRow label={label} icon={icon} hint={hint} htmlFor={id}>
      <Textarea
        id={id}
        name={name}
        maxLength={maxLength}
        defaultValue={value}
        rows={3}
        variant="default"
      />
    </PanelFormRow>
  );
};
