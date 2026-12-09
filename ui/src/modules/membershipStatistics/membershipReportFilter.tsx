import {
  type Icon,
  IconCategory,
  IconId,
  IconProgress,
  IconRefresh,
  IconSitemap,
  IconUsers,
} from '@tabler/icons-react';
import { Combobox, Command, Filter, Popover, useFilterContext } from 'erxes-ui';
import { parseAsString, parseAsStringLiteral, useQueryState, useQueryStates } from 'nuqs';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BRANCH_CATEGORIES, useBranchLabels, useBranchOptions } from '@/branches/useBranches.ts';
import {
  type ContactType,
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import { type StaffRegistrationStatus, useStaffStatusLabels } from '@/registrationReview/types.ts';
import {
  PeriodFilterChip,
  PeriodFilterView,
  reportDays,
  usePeriodField,
} from './membershipReportDate.tsx';
import { useReportLabels } from './membershipReportTable.tsx';

const contactTypes = ['company', 'customer'] as const satisfies ContactType[];
const membershipTypes = Object.values(REGISTRATION_MEMBERSHIP_TYPE_IDS).flat();

const staffStatuses = [
  'active',
  'expired',
  'materials_ended',
  'pending',
  'suspended',
] as const satisfies StaffRegistrationStatus[];

const kinds = ['new', 'renewal'] as const;

/** The report's filters, kept in the address so a filtered report can be shared. */
export const reportParams = {
  ...reportDays,
  reportType: parseAsStringLiteral(membershipTypes),
  reportBranch: parseAsString,
  reportContact: parseAsStringLiteral(contactTypes),
  reportCategory: parseAsStringLiteral(BRANCH_CATEGORIES),
  reportStatus: parseAsStringLiteral(staffStatuses),
  reportKind: parseAsStringLiteral(kinds),
};

export type BranchOption = { value: string; label: string };

type Option = { value: string; label: string };

type OptionKey = Exclude<keyof typeof reportParams, keyof typeof reportDays>;

interface ReportFilterField {
  key: OptionKey;
  label: string;
  icon: Icon;
  options: Option[];
  /** Filters that no longer fit once this one changes. */
  clears?: OptionKey[];
}

const useReportFilterFields = (branchOptions?: BranchOption[]): ReportFilterField[] => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipReport' });
  const { t: tMto } = useTranslation('mto');
  const typeLabels = useRegistrationTypeLabels();
  const branchLabels = useBranchLabels();
  const statusLabels = useStaffStatusLabels();
  const { kinds: kindLabels } = useReportLabels();
  const allBranches = useBranchOptions();
  const [contact] = useQueryState('reportContact', parseAsStringLiteral(contactTypes));
  const types = contact ? REGISTRATION_MEMBERSHIP_TYPE_IDS[contact] : membershipTypes;

  return [
    {
      key: 'reportContact',
      label: t('filters.contactType', 'Company or individual'),
      icon: IconUsers,
      options: [
        { value: 'company', label: tMto('organizations', 'Organizations') },
        { value: 'customer', label: tMto('individuals', 'Individuals') },
      ],
      clears: ['reportType'],
    },
    {
      key: 'reportType',
      label: t('filters.membershipType', 'Membership type'),
      icon: IconId,
      options: types.map((id) => ({ value: id, label: typeLabels[id] })),
    },
    {
      key: 'reportStatus',
      label: t('filters.status', 'Status'),
      icon: IconProgress,
      options: staffStatuses.map((status) => ({ value: status, label: statusLabels[status] })),
    },
    {
      key: 'reportKind',
      label: t('filters.kind', 'New or renewal'),
      icon: IconRefresh,
      options: kinds.map((kind) => ({ value: kind, label: kindLabels[kind] })),
    },
    {
      key: 'reportBranch',
      label: t('filters.branch', 'Branch association'),
      icon: IconSitemap,
      options: branchOptions ?? allBranches,
    },
    {
      key: 'reportCategory',
      label: t('filters.branchCategory', 'Branch category'),
      icon: IconCategory,
      options: BRANCH_CATEGORIES.map((category) => ({
        value: category,
        label: branchLabels.category[category],
      })),
    },
  ];
};

const OptionList = ({ field, onPicked }: { field: ReportFilterField; onPicked: () => void }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipReport' });
  const [value, setValue] = useQueryState(field.key);
  const [, setFilters] = useQueryStates(reportParams);

  const pick = (next: string) => {
    void setValue(next);

    if (field.clears) void setFilters(Object.fromEntries(field.clears.map((key) => [key, null])));
    onPicked();
  };

  return (
    <Command>
      <Command.Input placeholder={field.label} focusOnMount />
      <Command.List>
        <Command.Empty>{t('filters.none', 'Nothing found')}</Command.Empty>
        {field.options.map((option) => (
          <Command.Item
            key={option.value}
            value={option.value}
            keywords={[option.label]}
            onSelect={() => pick(option.value)}
          >
            <span className="truncate">{option.label}</span>
            <Combobox.Check checked={value === option.value} />
          </Command.Item>
        ))}
      </Command.List>
    </Command>
  );
};

const FilterChip = ({ field }: { field: ReportFilterField }) => {
  const [value] = useQueryState(field.key);
  const [open, setOpen] = useState(false);
  const FieldIcon = field.icon;

  return (
    <Filter.BarItem queryKey={field.key}>
      <Filter.BarName>
        <FieldIcon />
        {field.label}
      </Filter.BarName>
      <Popover open={open} onOpenChange={setOpen}>
        <Popover.Trigger render={<Filter.BarButton />}>
          {field.options.find((option) => option.value === value)?.label ?? value}
        </Popover.Trigger>
        <Combobox.Content>
          <OptionList field={field} onPicked={() => setOpen(false)} />
        </Combobox.Content>
      </Popover>
    </Filter.BarItem>
  );
};

const FilterView = ({ field }: { field: ReportFilterField }) => {
  const { resetFilterState } = useFilterContext();

  return (
    <Filter.View filterKey={field.key}>
      <OptionList field={field} onPicked={resetFilterState} />
    </Filter.View>
  );
};

type Filters = ReturnType<typeof useQueryStates<typeof reportParams>>[0];

/** The filter button's menu: the date, then the other filters, each opening its choices. */
const FilterMenu = ({ fields, filters }: { fields: ReportFilterField[]; filters: Filters }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipReport' });
  const period = usePeriodField();
  const PeriodIcon = period.icon;
  const filtered = Object.values(filters).some((value) => value !== null);

  return (
    <Filter.Popover>
      <Filter.Trigger
        isFiltered
        variant={filtered ? 'secondary' : 'outline'}
        size="icon"
        className="ml-0"
        aria-label={t('filters.label', 'Filter')}
      />
      <Combobox.Content>
        <Filter.View>
          <Command>
            <Filter.CommandInput
              placeholder={t('filters.label', 'Filter')}
              variant="secondary"
              focusOnMount
            />
            <Command.List>
              <Filter.Item
                value={period.key}
                keywords={[period.label]}
                active={filters.reportFrom !== null || filters.reportTo !== null}
              >
                <PeriodIcon />
                {period.label}
              </Filter.Item>
              {fields.map((field) => {
                const FieldIcon = field.icon;

                return (
                  <Filter.Item
                    key={field.key}
                    value={field.key}
                    keywords={[field.label]}
                    active={filters[field.key] !== null}
                  >
                    <FieldIcon />
                    {field.label}
                  </Filter.Item>
                );
              })}
            </Command.List>
          </Command>
        </Filter.View>
        <PeriodFilterView />
        {fields.map((field) => (
          <FilterView key={field.key} field={field} />
        ))}
      </Combobox.Content>
    </Filter.Popover>
  );
};

/** The report's filter: chips for what it filters by, and the filter button on the right. */
export const ReportFilterBar = ({
  branchOptions,
  children,
}: {
  branchOptions?: BranchOption[];
  children?: ReactNode;
}) => {
  const fields = useReportFilterFields(branchOptions);
  const [filters] = useQueryStates(reportParams);

  return (
    <Filter id="mto-membership-report">
      <Filter.Bar>
        <PeriodFilterChip />
        {fields.map((field) => (
          <FilterChip key={field.key} field={field} />
        ))}
        <div className="ml-auto flex items-center gap-2">
          {children}
          <FilterMenu fields={fields} filters={filters} />
        </div>
      </Filter.Bar>
    </Filter>
  );
};
