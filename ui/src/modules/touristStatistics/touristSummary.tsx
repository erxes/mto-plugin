import { IconChartBar } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import {
  Badge,
  Button,
  Card,
  DatePicker,
  Empty,
  PageContainer,
  PageHeader,
  PageSubHeader,
  Select,
  Spinner,
  toIsoDay,
  useFormat,
} from 'erxes-ui';
import { parseAsInteger, parseAsString, useQueryStates } from 'nuqs';
import { Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { orpc } from '~/orpc.ts';
import { TouristBreadcrumb } from './listControls.tsx';
import { MemberReport } from './memberReport.tsx';
import { MONTHS, monthLabel, type TouristStatistic } from './records.ts';
import { TouristCharts, TouristRangeCharts } from './touristCharts.tsx';

const countYearRange = (end: number, first: number) =>
  Array.from({ length: end - first + 1 }, (_, index) => end - index);

type DayRange = { from: string; to: string };

const PeriodPicker = ({
  year,
  month,
  range,
  clear,
  onChange,
  onRangeChange,
}: {
  year: number;
  month: number;
  range: DayRange | null;
  clear: boolean;
  onChange: (year: number | null, month: number | null) => void;
  onRangeChange: (range: DayRange) => void;
}) => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });
  const [latestYear] = useState(() => new Date().getFullYear() + 1);
  const years = countYearRange(latestYear, 2006);
  const options = years.includes(year) ? years : [year, ...years];

  return (
    <PageSubHeader>
      <Select value={String(year)} onValueChange={(value) => onChange(Number(value), month)}>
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
      <Select value={String(month)} onValueChange={(value) => onChange(year, Number(value))}>
        <Select.Trigger aria-label={t('filters.month', 'Month')} className="w-24">
          <Select.Value />
        </Select.Trigger>
        <Select.Content>
          {MONTHS.map((option) => (
            <Select.Item key={option} value={String(option)}>
              {monthLabel(option)}
            </Select.Item>
          ))}
        </Select.Content>
      </Select>
      <div className="w-64">
        <DatePicker
          mode="range"
          value={range ?? undefined}
          placeholder={t('filters.range', 'Custom range')}
          aria-label={t('filters.range', 'Custom range')}
          clearable={false}
          onChange={(value) => {
            if (value && !(value instanceof Date) && !Array.isArray(value) && value.from) {
              const from = toIsoDay(value.from);

              onRangeChange({ from, to: value.to ? toIsoDay(value.to) : from });
            }
          }}
        />
      </div>
      {clear && (
        <Button variant="ghost" onClick={() => onChange(null, null)}>
          {t('filters.clear', 'Clear')}
        </Button>
      )}
    </PageSubHeader>
  );
};

const SummaryCards = ({ statistic }: { statistic: TouristStatistic }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });
  const format = useFormat();
  const period = `${statistic.year}-${monthLabel(statistic.month)}`;

  const cards = [
    {
      label: t('cards.yearTotal', 'Arrivals in {{year}}', { year: statistic.year }),
      value: statistic.yearTotal,
    },
    {
      label: t('cards.throughPreviousMonth', 'Arrivals before {{period}}', { period }),
      value: statistic.throughPreviousMonth,
      change: statistic.changePercent,
    },
    {
      label: t('cards.monthTotal', 'Arrivals in {{period}}', { period }),
      value: statistic.monthTotal,
    },
    {
      label: statistic.day
        ? t('cards.dayTotal', 'Arrivals on {{day}}', { day: statistic.day })
        : t('cards.dayTotalEmpty', 'Daily arrivals'),
      value: statistic.day ? statistic.dayTotal : null,
    },
  ];

  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {cards.map(({ label, value, change }) => (
        <Card key={label}>
          <Card.Header>
            <Card.Description>{label}</Card.Description>
          </Card.Header>
          <Card.Content>
            <div className="flex items-baseline gap-2 text-2xl font-semibold tabular-nums">
              {value === null ? '—' : format.number(value)}
              {change != null && (
                <Badge variant={change > 0 ? 'success' : change < 0 ? 'destructive' : 'secondary'}>
                  {change > 0 ? '+' : ''}
                  {format.number(change)}%
                </Badge>
              )}
            </div>
          </Card.Content>
        </Card>
      ))}
    </div>
  );
};

const RangeReport = ({ from, to }: DayRange) => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });
  const format = useFormat();

  const report = useQuery(
    orpc.touristStatistics.rangeSummary.queryOptions({ input: { from, to } }),
  );

  if (report.isPending) return <Spinner area="lg" />;

  if (report.isError)
    return (
      <p role="alert" className="text-sm text-destructive">
        {report.error.message}
      </p>
    );

  return (
    <>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <Card.Header>
            <Card.Description>
              {t('cards.rangeTotal', 'Arrivals {{from}} – {{to}}', { from, to })}
            </Card.Description>
          </Card.Header>
          <Card.Content>
            <div className="text-2xl font-semibold tabular-nums">
              {format.number(report.data.total)}
            </div>
          </Card.Content>
        </Card>
      </div>
      <Suspense fallback={<Spinner area="lg" />}>
        <TouristRangeCharts statistic={report.data} />
      </Suspense>
    </>
  );
};

const periodParams = {
  year: parseAsInteger,
  month: parseAsInteger,
  from: parseAsString,
  to: parseAsString,
};

export const TouristStatisticsPage = () => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });
  const [period, setPeriod] = useQueryStates(periodParams);
  const year = period.year && period.year >= 1 && period.year <= 9999 ? period.year : undefined;
  const month = period.month && period.month >= 1 && period.month <= 12 ? period.month : undefined;
  const summary = useQuery(orpc.touristStatistics.summary.queryOptions({ input: { year, month } }));
  const [now] = useState(() => new Date());
  const range = period.from && period.to ? { from: period.from, to: period.to } : null;

  return (
    <PageContainer>
      <PageHeader>
        <PageHeader.Start>
          <TouristBreadcrumb />
        </PageHeader.Start>
      </PageHeader>
      <PeriodPicker
        year={year ?? summary.data?.year ?? now.getFullYear()}
        month={month ?? summary.data?.month ?? now.getMonth() + 1}
        range={range}
        clear={Object.values(period).some((value) => value !== null)}
        onChange={(nextYear, nextMonth) =>
          void setPeriod({ year: nextYear, month: nextMonth, from: null, to: null })
        }
        onRangeChange={(next) => void setPeriod({ year: null, month: null, ...next })}
      />
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4">
        {range && <RangeReport {...range} />}
        {!range && summary.isPending && <Spinner area="lg" />}
        {!range && summary.isError && (
          <p role="alert" className="text-sm text-destructive">
            {summary.error.message}
          </p>
        )}
        {!range && summary.data?.hasArrivals && (
          <>
            <SummaryCards statistic={summary.data} />
            <Suspense fallback={<Spinner area="lg" />}>
              <TouristCharts statistic={summary.data} />
            </Suspense>
          </>
        )}
        {!range && summary.data && (
          <MemberReport year={summary.data.year} month={summary.data.month} />
        )}
        {!range && summary.data && !summary.data.hasArrivals && (
          <Empty>
            <Empty.Header>
              <Empty.Media variant="icon">
                <IconChartBar />
              </Empty.Media>
              <Empty.Title>{t('statistic.emptyTitle', 'No tourist counts yet')}</Empty.Title>
              <Empty.Description>
                {t(
                  'statistic.emptyDescription',
                  'Add countries and daily tourist counts to see totals.',
                )}
              </Empty.Description>
            </Empty.Header>
          </Empty>
        )}
      </div>
    </PageContainer>
  );
};
