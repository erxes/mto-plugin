import { IconX } from '@tabler/icons-react';
import {
  Button,
  Combobox,
  Command,
  Filter,
  isRule,
  listFilterQuery,
  type MemberQueries,
  memberName,
  PageSubHeader,
  Skeleton,
  type TListFilterField,
  useFilterContext,
  useFormat,
  useMembersById,
} from 'erxes-ui';
import { useQueryStates } from 'nuqs';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EDITABLE_TYPES, type FilterPart, ValueEditor, valuesOf } from './ValueEditor.tsx';

const pathOf = (part: FilterPart): string | undefined =>
  isRule(part) ? part.path : part.rules.map(pathOf).find(Boolean);

const MemberNames = ({ ids, members }: { ids: string[]; members: MemberQueries }) => {
  const people = useMembersById(ids, members);

  return ids
    .map((id) => {
      const person = people.get(id);

      return person ? memberName(person) : id;
    })
    .join(', ');
};

const ChipValue = ({
  field,
  part,
  members,
}: {
  field?: TListFilterField;
  part: FilterPart;
  members?: MemberQueries;
}) => {
  const { t } = useTranslation('views', { keyPrefix: 'filter' });
  const values = valuesOf(part);

  if (field?.type === 'member' && members)
    return <MemberNames ids={values.map(String)} members={members} />;

  return values
    .map((value) => {
      if (typeof value === 'boolean') return value ? t('yes', 'Yes') : t('no', 'No');

      if (typeof value !== 'string' && typeof value !== 'number') return '…';

      return field?.options?.find((option) => option.value === value)?.label ?? String(value);
    })
    .join(isRule(part) ? ', ' : ' – ');
};

const FilterChip = ({
  label,
  field,
  part,
  members,
  onOpen,
  onRemove,
}: {
  label: string;
  field?: TListFilterField;
  part: FilterPart;
  members?: MemberQueries;
  onOpen?: () => void;
  onRemove: () => void;
}) => {
  const { t } = useTranslation('views', { keyPrefix: 'filter' });
  const Icon = field?.icon;

  return (
    <div className="flex h-7 items-stretch gap-px rounded bg-muted text-sm font-medium shadow-xs">
      <Filter.BarName>
        {Icon && <Icon />}
        {label}
      </Filter.BarName>
      <Filter.BarButton disabled={!onOpen} onClick={onOpen}>
        <ChipValue field={field} part={part} members={members} />
      </Filter.BarButton>
      <Button
        variant="segment"
        size="icon"
        aria-label={t('remove-named', { name: label, defaultValue: 'Remove {{name}} filter' })}
        onClick={onRemove}
      >
        <IconX />
      </Button>
    </div>
  );
};

const FilterMenu = ({
  fields,
  parts,
  members,
  filtered,
  onChange,
}: {
  fields: TListFilterField[];
  parts: FilterPart[];
  members?: MemberQueries;
  filtered: boolean;
  onChange: (path: string, next: FilterPart | null) => void;
}) => {
  const { t } = useTranslation('views', { keyPrefix: 'filter' });
  const { resetFilterState } = useFilterContext();

  return (
    <>
      <Filter.Popover>
        <Filter.Trigger isFiltered={filtered} aria-label={t('label', 'Filter')} />
        <Combobox.Content>
          <Filter.View>
            <Command>
              <Filter.CommandInput placeholder={t('label', 'Filter')} variant="secondary" />
              <Command.List>
                <Filter.SearchValueTrigger />
                {fields.map(({ path, label, icon: Icon }) => (
                  <Filter.Item key={path} value={path} keywords={[label]}>
                    {Icon && <Icon />}
                    {label}
                  </Filter.Item>
                ))}
              </Command.List>
            </Command>
          </Filter.View>
          {fields.map((field) => (
            <Filter.View key={field.path} filterKey={field.path}>
              <ValueEditor
                field={field}
                part={parts.find((part) => pathOf(part) === field.path)}
                members={members}
                onApply={(next) => {
                  onChange(field.path, next);
                  resetFilterState();
                }}
              />
            </Filter.View>
          ))}
        </Combobox.Content>
      </Filter.Popover>
      <Filter.Dialog>
        <Filter.View filterKey="searchValue" inDialog>
          <Filter.DialogStringView filterKey="searchValue" />
        </Filter.View>
      </Filter.Dialog>
    </>
  );
};

const RecordsFound = ({
  totalCount,
  overallCount,
}: {
  totalCount?: number | null;
  overallCount?: number | null;
}) => {
  const { t } = useTranslation();
  const { t: tMto } = useTranslation('mto');
  const format = useFormat();

  if (totalCount === undefined || totalCount === null)
    return (
      <div className="h-7 whitespace-nowrap text-sm font-medium leading-7 text-muted-foreground">
        <Skeleton className="mt-1.5 inline-block h-4 w-20" />
      </div>
    );

  const found = `${format.number(totalCount)} ${t('records-found', { count: totalCount, defaultValue: 'records found' })}`;

  return (
    <div className="h-7 whitespace-nowrap text-sm font-medium leading-7 text-muted-foreground">
      {overallCount === undefined || overallCount === null || overallCount === totalCount
        ? found
        : `${tMto('total', 'Total')} ${format.number(overallCount)} · ${found}`}
    </div>
  );
};

const FilterChips = ({
  fields,
  editable,
  parts,
  members,
  onChange,
}: {
  fields: TListFilterField[];
  editable: TListFilterField[];
  parts: FilterPart[];
  members?: MemberQueries;
  onChange: (path: string, next: FilterPart | null) => void;
}) => {
  const { setOpen, setView } = useFilterContext();

  return parts.map((part) => {
    const path = pathOf(part) ?? '';
    const field = fields.find((item) => item.path === path);
    const open = Boolean(field && editable.includes(field));

    return (
      <FilterChip
        key={JSON.stringify(part)}
        label={field?.label ?? path}
        field={field}
        part={part}
        members={members}
        onOpen={
          open
            ? () => {
                setView(path);
                setOpen(true);
              }
            : undefined
        }
        onRemove={() => onChange(path, null)}
      />
    );
  });
};

export const ListFilterBar = ({
  id,
  fields,
  members,
  totalCount,
  overallCount,
  chips,
  children,
}: {
  id: string;
  fields: TListFilterField[];
  members?: MemberQueries;
  totalCount?: number | null;
  overallCount?: number | null;
  chips?: ReactNode;
  children?: ReactNode;
}) => {
  const [{ advanced, searchValue }, setQueries] = useQueryStates(listFilterQuery, {
    history: 'replace',
  });

  const parts = advanced?.rules ?? [];

  const editable = fields.filter(
    (field) => EDITABLE_TYPES.includes(field.type) && (field.type !== 'member' || members),
  );

  const setPart = (path: string, next: FilterPart | null) => {
    const rules = [...parts.filter((part) => pathOf(part) !== path), ...(next ? [next] : [])];

    void setQueries({ advanced: rules.length ? { match: advanced?.match ?? 'all', rules } : null });
  };

  return (
    <PageSubHeader>
      <Filter id={id}>
        <Filter.Bar>
          <FilterMenu
            fields={editable}
            parts={parts}
            members={members}
            filtered={parts.length > 0 || Boolean(searchValue)}
            onChange={setPart}
          />
          <Filter.SearchValueBarItem />
          <FilterChips
            fields={fields}
            editable={editable}
            parts={parts}
            members={members}
            onChange={setPart}
          />
          {chips}
          <RecordsFound totalCount={totalCount} overallCount={overallCount} />
          {children && <div className="ml-auto flex items-center gap-2">{children}</div>}
        </Filter.Bar>
      </Filter>
    </PageSubHeader>
  );
};
