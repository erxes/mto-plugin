import { IconCheck } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import {
  Button,
  Command,
  DatePicker,
  Input,
  isRule,
  type MemberQueries,
  memberName,
  type TConditionGroup,
  type TConditionRule,
  type TListFilterField,
  toIsoDay,
} from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

export type FilterPart = TConditionRule | TConditionGroup;

type ValueEditorProps = {
  field: TListFilterField;
  part?: FilterPart;
  members?: MemberQueries;
  onApply: (next: FilterPart | null) => void;
};

type OptionListProps = Omit<ValueEditorProps, 'members'> & {
  options: { value: string | boolean; label: string }[];
};

export const EDITABLE_TYPES = ['text', 'number', 'date', 'boolean', 'select', 'member'];

export const valuesOf = (part: FilterPart | undefined): unknown[] => {
  if (!part) return [];

  if (!isRule(part)) return part.rules.flatMap(valuesOf);

  return Array.isArray(part.value) ? part.value : [part.value];
};

const OptionList = ({ field, part, options, onApply }: OptionListProps) => {
  const selected = valuesOf(part);

  return (
    <Command shouldFilter={false}>
      <Command.List>
        {options.map((option) => {
          const checked = selected.includes(option.value);

          return (
            <Command.Item
              key={String(option.value)}
              value={String(option.value)}
              onSelect={() =>
                onApply(
                  checked
                    ? null
                    : typeof option.value === 'boolean'
                      ? { path: field.path, op: 'eq', value: option.value }
                      : { path: field.path, op: 'in', value: [option.value] },
                )
              }
            >
              {option.label}
              {checked && <IconCheck className="ml-auto size-4" aria-hidden="true" />}
            </Command.Item>
          );
        })}
      </Command.List>
    </Command>
  );
};

const MemberList = ({ members, ...props }: ValueEditorProps & { members: MemberQueries }) => {
  const team = useQuery(members.team);

  const options = (team.data?.data ?? []).map((member) => ({
    value: member.id,
    label: memberName(member),
  }));

  return <OptionList {...props} options={options} />;
};

const TextInput = ({ field, part, onApply }: ValueEditorProps) => {
  const { t } = useTranslation('ui', { keyPrefix: 'filter' });
  const number = field.type === 'number';

  const [text, setText] = useState(() => {
    const value = part && isRule(part) ? part.value : undefined;

    return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  });

  return (
    <form
      className="flex flex-col gap-2 p-2"
      onSubmit={(event) => {
        event.preventDefault();
        const value = text.trim();

        if (!value) onApply(null);
        else if (number) onApply({ path: field.path, op: 'eq', value: Number(value) });
        else onApply({ path: field.path, op: 'contains', value });
      }}
    >
      <Input
        type={number ? 'number' : 'text'}
        aria-label={field.label}
        placeholder={field.label}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <Button type="submit">{t('apply', 'Apply')}</Button>
    </form>
  );
};

const DateRangeInput = ({ field, part, onApply }: ValueEditorProps) => {
  const [range, setRange] = useState<{ from?: Date | string; to?: Date | string }>(() => {
    const [from, to] = valuesOf(part).map((value) =>
      typeof value === 'string' ? value : undefined,
    );

    return { from, to };
  });

  return (
    <DatePicker
      inline
      mode="range"
      value={range}
      clearable={false}
      onChange={(next) => {
        if (!next || next instanceof Date || Array.isArray(next)) return;

        setRange(next);

        if (next.from && next.to)
          onApply({
            match: 'all',
            rules: [
              { path: field.path, op: 'gte', value: toIsoDay(next.from) },
              { path: field.path, op: 'lte', value: toIsoDay(next.to) },
            ],
          });
      }}
    />
  );
};

export const ValueEditor = ({ members, ...props }: ValueEditorProps) => {
  const { t } = useTranslation('views', { keyPrefix: 'filter' });
  const { field } = props;

  if (field.type === 'boolean')
    return (
      <OptionList
        {...props}
        options={[
          { value: true, label: t('yes', 'Yes') },
          { value: false, label: t('no', 'No') },
        ]}
      />
    );

  if (field.type === 'select') return <OptionList {...props} options={field.options ?? []} />;

  if (field.type === 'member' && members) return <MemberList {...props} members={members} />;

  if (field.type === 'date') return <DateRangeInput {...props} />;

  return <TextInput {...props} />;
};
