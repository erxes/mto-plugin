import { IconChartPie } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, PageContainer, PageSubHeader, Select, Spinner, useFormat } from 'erxes-ui';
import { parseAsInteger, parseAsString, parseAsStringLiteral, useQueryStates } from 'nuqs';
import { type ReactNode, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  type RegistrationMembershipTypeId,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import { useBranchOptions } from '@/branches/useBranches.ts';
import { REGISTRATION_QUEUES } from '@/registrationReview/queueLinks.ts';
import { ContentPageHeader } from '~/components/ContentPageHeader.tsx';
import { orpc } from '~/orpc.ts';
import { MembershipCharts } from './membershipCharts.tsx';
import { CountButton, MembershipRegistrationsSheet } from './membershipRegistrationsSheet.tsx';
import { BranchTable, CoverageTable, OverlapCards, OverlapTable } from './membershipLists.tsx';
import { MembershipTypeTable, PaymentTable, StatusTable } from './membershipTables.tsx';
import { type MembershipStatistic, STATISTIC_PATH, type StatisticCount, sumOf } from './records.ts';

const ALL_TYPES = 'all';
const ALL_BRANCHES = 'all';

type Period = {
  year: number | null;
  membershipTypeId: RegistrationMembershipTypeId | null;
  branchId: string | null;
};

const membershipTypes = Object.values(REGISTRATION_MEMBERSHIP_TYPE_IDS).flat();

const BranchPicker = ({
  branchId,
  onChange,
}: {
  branchId: string | null;
  onChange: (branchId: string | null) => void;
}) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const branches = useBranchOptions();

  return (
    <Select
      value={branchId ?? ALL_BRANCHES}
      onValueChange={(value) => onChange(value === ALL_BRANCHES ? null : value)}
    >
      <Select.Trigger aria-label={t('filters.branch', 'Branch')} className="w-72">
        <Select.Value />
      </Select.Trigger>
      <Select.Content>
        <Select.Item value={ALL_BRANCHES}>{t('filters.allBranches', 'All branches')}</Select.Item>
        {branches.map((branch) => (
          <Select.Item key={branch.value} value={branch.value}>
            {branch.label}
          </Select.Item>
        ))}
      </Select.Content>
    </Select>
  );
};

const PeriodPicker = ({
  year,
  years,
  membershipTypeId,
  branchId,
  clear,
  onChange,
}: {
  year: number;
  years: number[];
  membershipTypeId: RegistrationMembershipTypeId | null;
  branchId: string | null;
  clear: boolean;
  onChange: (period: Partial<Period>) => void;
}) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const labels = useRegistrationTypeLabels();
  const options = years.includes(year) ? years : [year, ...years];

  return (
    <PageSubHeader>
      <Select value={String(year)} onValueChange={(value) => onChange({ year: Number(value) })}>
        <Select.Trigger aria-label={t('filters.year', 'Year')} className="w-28">
          <Select.Value />
        </Select.Trigger>
        <Select.Content>
          {options.map((option) => (
            <Select.Item key={option} value={String(option)}>
              {option}
            </Select.Item>
          ))}
        </Select.Content>
      </Select>
      <Select
        value={membershipTypeId ?? ALL_TYPES}
        onValueChange={(value) =>
          onChange({ membershipTypeId: value === ALL_TYPES ? null : value })
        }
      >
        <Select.Trigger
          aria-label={t('filters.membershipType', 'Membership type')}
          className="w-72"
        >
          <Select.Value />
        </Select.Trigger>
        <Select.Content>
          <Select.Item value={ALL_TYPES}>
            {t('filters.allTypes', 'All membership types')}
          </Select.Item>
          {membershipTypes.map((id) => (
            <Select.Item key={id} value={id}>
              {labels[id]}
            </Select.Item>
          ))}
        </Select.Content>
      </Select>
      <BranchPicker branchId={branchId} onChange={(next) => onChange({ branchId: next })} />
      {clear && (
        <Button
          variant="ghost"
          onClick={() => onChange({ year: null, membershipTypeId: null, branchId: null })}
        >
          {t('filters.clear', 'Clear')}
        </Button>
      )}
    </PageSubHeader>
  );
};

interface SummaryCard {
  label: string;
  value: ReactNode;
  note?: string;
}

const counted = (label: string, value: number, count: StatisticCount): SummaryCard => ({
  label,
  value: <CountButton value={value} title={label} count={count} />,
});

const SummaryCards = ({ statistic }: { statistic: MembershipStatistic }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const format = useFormat();
  const { year, months } = statistic;

  const cards: SummaryCard[] = [
    counted(t('cards.members', 'Current members'), statistic.members, { kind: 'members' }),
    counted(t('cards.expired', 'Expired members'), statistic.expired, { kind: 'expired' }),
    counted(t('cards.registrations', 'All registrations'), statistic.registrations, {
      kind: 'registrations',
    }),
    {
      label: t('cards.joining', 'Joining fees in {{year}}', { year }),
      value: `${format.number(sumOf(months, 'joiningAmount'))} ₮`,
      note: t('cards.payments', 'Payments: {{count}}', { count: sumOf(months, 'joiningCount') }),
    },
    {
      label: t('cards.renewal', 'Renewal fees in {{year}}', { year }),
      value: `${format.number(sumOf(months, 'renewalAmount'))} ₮`,
      note: t('cards.payments', 'Payments: {{count}}', { count: sumOf(months, 'renewalCount') }),
    },
  ];

  return (
    <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
      {cards.map(({ label, value, note }) => (
        <Card key={label}>
          <Card.Header>
            <Card.Description>{label}</Card.Description>
          </Card.Header>
          <Card.Content>
            <div className="text-2xl font-semibold tabular-nums">{value}</div>
            {note && <p className="text-sm text-muted-foreground">{note}</p>}
          </Card.Content>
        </Card>
      ))}
    </div>
  );
};

const periodParams = {
  year: parseAsInteger,
  membershipTypeId: parseAsStringLiteral(membershipTypes),
  branchId: parseAsString,
};

export const MembershipStatisticsPage = () => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const [period, setPeriod] = useQueryStates(periodParams);
  const [now] = useState(() => new Date());
  const year = period.year && period.year >= 1 && period.year <= 9999 ? period.year : undefined;

  const input = {
    year,
    membershipTypeId: period.membershipTypeId ?? undefined,
    branchId: period.branchId ?? undefined,
  };

  const summary = useQuery(orpc.membershipStatistics.summary.queryOptions({ input }));
  const branches = useQuery(orpc.membershipStatistics.branchSummary.queryOptions({ input }));

  return (
    <PageContainer>
      <ContentPageHeader
        items={[
          { label: t('breadcrumb.registrations', 'Registrations'), to: REGISTRATION_QUEUES },
          {
            label: t('breadcrumb.statistics', 'Membership statistics'),
            to: STATISTIC_PATH,
            icon: IconChartPie,
          },
        ]}
      />
      <PeriodPicker
        year={year ?? summary.data?.year ?? now.getFullYear()}
        years={summary.data?.years.map((row) => row.year).toReversed() ?? []}
        membershipTypeId={period.membershipTypeId}
        branchId={period.branchId}
        clear={Object.values(period).some((value) => value !== null)}
        onChange={(next) => void setPeriod(next)}
      />
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4">
        {(summary.isPending || branches.isPending) && <Spinner area="lg" />}
        {summary.isError && (
          <p role="alert" className="text-sm text-destructive">
            {summary.error.message}
          </p>
        )}
        {summary.data && (
          <>
            <SummaryCards statistic={summary.data} />
            <StatusTable statistic={summary.data} />
            <div className="grid items-start gap-4 xl:grid-cols-2">
              <PaymentTable statistic={summary.data} />
              <MembershipTypeTable statistic={summary.data} />
            </div>
            <Suspense fallback={<Spinner area="lg" />}>
              <MembershipCharts statistic={summary.data} />
            </Suspense>
          </>
        )}
        {branches.isError && (
          <p role="alert" className="text-sm text-destructive">
            {branches.error.message}
          </p>
        )}
        {branches.data && (
          <>
            <BranchTable statistic={branches.data} />
            <OverlapCards statistic={branches.data} />
            <OverlapTable statistic={branches.data} />
            <CoverageTable statistic={branches.data} />
          </>
        )}
      </div>
      <MembershipRegistrationsSheet period={input} />
    </PageContainer>
  );
};
