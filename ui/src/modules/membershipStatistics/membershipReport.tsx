import { useQuery } from '@tanstack/react-query';
import { Button, Card, Select, Skeleton, useFormat } from 'erxes-ui';
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBranchOptions } from '@/branches/useBranches.ts';
import {
  type ContactType,
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import { CsvExportButton } from '@/registrationReview/RegistrationExport.tsx';
import { orpc } from '~/orpc.ts';
import { MembershipReportTable, reportLines, useReportLabels } from './membershipReportTable.tsx';
import { ReportStatuses } from './membershipReportStatuses.tsx';
import type { MembershipReport as Report } from './records.ts';

const ALL = 'all';
const contactTypes = ['company', 'customer'] as const satisfies ContactType[];
const membershipTypes = Object.values(REGISTRATION_MEMBERSHIP_TYPE_IDS).flat();
const months = Array.from({ length: 12 }, (_, index) => index + 1);

const reportParams = {
  reportYear: parseAsInteger,
  reportMonth: parseAsInteger,
  reportType: parseAsStringLiteral(membershipTypes),
  reportBranch: parseAsString,
  reportContact: parseAsStringLiteral(contactTypes),
};

type Filters = ReturnType<typeof useQueryStates<typeof reportParams>>[0];

const noFilters: Filters = {
  reportYear: null,
  reportMonth: null,
  reportType: null,
  reportBranch: null,
  reportContact: null,
};

const FilterSelect = ({
  label,
  value,
  options,
  allLabel,
  className,
  onChange,
}: {
  label: string;
  value: string | number | null;
  options: { value: string; label: string }[];
  allLabel?: string;
  className: string;
  onChange: (value: string | null) => void;
}) => (
  <Select
    value={value === null ? ALL : String(value)}
    onValueChange={(next) => onChange(next === ALL ? null : next)}
  >
    <Select.Trigger aria-label={label} className={className}>
      <Select.Value />
    </Select.Trigger>
    <Select.Content>
      {allLabel && <Select.Item value={ALL}>{allLabel}</Select.Item>}
      {options.map((option) => (
        <Select.Item key={option.value} value={option.value}>
          {option.label}
        </Select.Item>
      ))}
    </Select.Content>
  </Select>
);

type BranchOption = { value: string; label: string };

const ReportFilters = ({
  year,
  filters,
  branchOptions,
  onChange,
}: {
  year: number;
  filters: Filters;
  branchOptions?: BranchOption[];
  onChange: (next: Partial<Filters>) => void;
}) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipReport' });
  const { t: tMto } = useTranslation('mto');
  const typeLabels = useRegistrationTypeLabels();
  const allBranches = useBranchOptions();
  const branches = branchOptions ?? allBranches;
  const years = Array.from({ length: 6 }, (_, index) => String(year - index));

  const types = filters.reportContact
    ? REGISTRATION_MEMBERSHIP_TYPE_IDS[filters.reportContact]
    : membershipTypes;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <FilterSelect
        label={t('filters.year', 'Year')}
        value={filters.reportYear ?? year}
        options={years.map((value) => ({ value, label: value }))}
        className="w-28"
        onChange={(value) => onChange({ reportYear: value === null ? null : Number(value) })}
      />
      <FilterSelect
        label={t('filters.month', 'Month')}
        value={filters.reportMonth}
        allLabel={t('filters.allMonths', 'All months')}
        options={months.map((month) => ({
          value: String(month),
          label: t('filters.monthOption', 'Month {{month}}', { month }),
        }))}
        className="w-36"
        onChange={(value) => onChange({ reportMonth: value === null ? null : Number(value) })}
      />
      <FilterSelect
        label={t('filters.contactType', 'Company or individual')}
        value={filters.reportContact}
        allLabel={t('filters.allContacts', 'Companies and individuals')}
        options={[
          { value: 'company', label: tMto('organizations', 'Organizations') },
          { value: 'customer', label: tMto('individuals', 'Individuals') },
        ]}
        className="w-56"
        onChange={(value) =>
          onChange({
            reportContact: contactTypes.find((type) => type === value) ?? null,
            reportType: null,
          })
        }
      />
      <FilterSelect
        label={t('filters.membershipType', 'Membership type')}
        value={filters.reportType}
        allLabel={t('filters.allTypes', 'All membership types')}
        options={types.map((id) => ({ value: id, label: typeLabels[id] }))}
        className="w-64"
        onChange={(value) => onChange({ reportType: types.find((id) => id === value) ?? null })}
      />
      <FilterSelect
        label={t('filters.branch', 'Branch')}
        value={filters.reportBranch}
        allLabel={t('filters.allBranches', 'All branches')}
        options={branches}
        className="w-64"
        onChange={(value) => onChange({ reportBranch: value })}
      />
      {Object.values(filters).some((value) => value !== null) && (
        <Button variant="ghost" onClick={() => onChange(noFilters)}>
          {t('filters.clear', 'Clear')}
        </Button>
      )}
    </div>
  );
};

const YearCards = ({ report }: { report: Report }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipReport' });
  const format = useFormat();
  const { year, totals } = report;

  const cards = [
    {
      label: t('cards.paid', 'Fees paid in {{year}}', { year }),
      value: `${format.number(totals.paidAmount)} ₮`,
    },
    {
      label: t('cards.joining', 'Joining fees in {{year}}', { year }),
      value: `${format.number(totals.joiningAmount)} ₮`,
    },
    {
      label: t('cards.joined', 'Members joined in {{year}}', { year }),
      value: format.number(totals.joinedCount),
    },
  ];

  return (
    <div className="grid gap-3 md:grid-cols-3">
      {cards.map(({ label, value }) => (
        <Card key={label}>
          <Card.Header>
            <Card.Description>{label}</Card.Description>
          </Card.Header>
          <Card.Content>
            <div className="text-2xl font-semibold tabular-nums">{value}</div>
          </Card.Content>
        </Card>
      ))}
    </div>
  );
};

const ReportExport = ({ report, title }: { report: Report; title: string }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipReport' });
  const typeLabels = useRegistrationTypeLabels();
  const { kinds, issueText } = useReportLabels();

  const period = report.month
    ? `${report.year}-${String(report.month).padStart(2, '0')}`
    : report.year;

  return (
    <CsvExportButton
      filename={`mto-membership-report-${period}.csv`}
      label={t('export', 'Download CSV')}
      headings={[
        title,
        t('columns.membershipType', 'Membership type'),
        t('columns.kind', 'New or renewal'),
        t('columns.approvedCount', 'Approved'),
        t('columns.unitFee', 'Fee'),
        t('columns.approvedAmount', 'Approved amount'),
        t('columns.pendingCount', 'Pending'),
        t('columns.amountDue', 'Amount due'),
        t('columns.issueCount', 'Rejected or held'),
        t('columns.reasons', 'Reasons'),
      ]}
      loadRows={() =>
        Promise.resolve(
          reportLines(report).map((line) => [
            '',
            typeLabels[line.membershipTypeId],
            kinds[line.kind],
            line.approvedCount,
            line.unitFee,
            line.approvedAmount,
            line.pendingCount,
            line.pendingAmount,
            line.issueCount,
            line.issues.map(issueText).join('\n'),
          ]),
        )
      }
    />
  );
};

export const MembershipReport = ({ branchOptions }: { branchOptions?: BranchOption[] }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipReport' });
  const [filters, setFilters] = useQueryStates(reportParams);
  const [thisYear] = useState(() => new Date().getFullYear());

  const report = useQuery(
    orpc.membershipStatistics.report.queryOptions({
      input: {
        year: filters.reportYear ?? undefined,
        month: filters.reportMonth ?? undefined,
        membershipTypeId: filters.reportType ?? undefined,
        branchId: filters.reportBranch ?? undefined,
        contactType: filters.reportContact ?? undefined,
      },
    }),
  );

  const data = report.data;

  const title = data?.month
    ? t('title.month', 'Membership report, {{year}} month {{month}}', data)
    : t('title.year', 'Membership report, {{year}}', { year: data?.year });

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-muted-foreground">
          {t('heading', 'Membership report')}
        </h2>
        {data && <ReportExport report={data} title={title} />}
      </div>
      <ReportFilters
        year={thisYear}
        filters={filters}
        branchOptions={branchOptions}
        onChange={(next) => void setFilters(next)}
      />
      {report.isError && (
        <p role="alert" className="text-sm text-destructive-text">
          {report.error.message}
        </p>
      )}
      {report.isPending && <Skeleton className="h-64 w-full" />}
      {data && (
        <>
          <YearCards report={data} />
          <ReportStatuses report={data} />
          <MembershipReportTable title={title} report={data} />
        </>
      )}
    </section>
  );
};
