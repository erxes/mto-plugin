import {
  Card,
  type ChartConfig,
  ChartContainer,
  ChartLegendContent,
  ChartTooltipContent,
  useFormat,
} from 'erxes-ui';
import { lazy, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type * as Recharts from 'recharts';
import { monthLabel, type TouristStatistic } from './records.ts';

type ChartComponents = Pick<
  typeof Recharts,
  | 'Bar'
  | 'BarChart'
  | 'CartesianGrid'
  | 'Legend'
  | 'Pie'
  | 'PieChart'
  | 'Tooltip'
  | 'XAxis'
  | 'YAxis'
>;

interface ChartProps {
  statistic: TouristStatistic;
  charts: ChartComponents;
}

const PIE_COLORS = [
  'var(--chart-500)',
  'var(--success)',
  'var(--warning)',
  'var(--destructive)',
  'var(--chart-3)',
  'var(--info)',
  'var(--chart-300)',
  'var(--chart-700)',
  'var(--chart-1)',
  'var(--chart-950)',
];

const ChartCard = ({
  title,
  empty,
  children,
}: {
  title: string;
  empty: boolean;
  children: ReactNode;
}) => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });

  return (
    <Card className="min-w-0">
      <Card.Header>
        <Card.Title>{title}</Card.Title>
      </Card.Header>
      <Card.Content>
        {empty ? (
          <p className="text-sm text-muted-foreground">
            {t('charts.empty', 'No data for this period.')}
          </p>
        ) : (
          children
        )}
      </Card.Content>
    </Card>
  );
};

const MonthlyComparison = ({ statistic, charts }: ChartProps) => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });
  const format = useFormat();
  const { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } = charts;

  const config: ChartConfig = {
    previousYear: { label: String(statistic.previousYear), color: 'var(--muted-foreground)' },
    selectedYear: { label: String(statistic.year), color: 'var(--chart-2)' },
  };

  const rows = statistic.months.map(({ month, ...totals }) => ({
    month: monthLabel(month),
    ...totals,
  }));

  const hasData = statistic.months.some(
    ({ previousYear, selectedYear }) => previousYear > 0 || (selectedYear ?? 0) > 0,
  );

  return (
    <ChartCard
      title={t('charts.monthsComparison', 'Arrivals by month in {{previousYear}} and {{year}}', {
        previousYear: statistic.previousYear,
        year: statistic.year,
      })}
      empty={!hasData}
    >
      <ChartContainer config={config} className="h-80 w-full">
        <BarChart responsive data={rows}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="month" />
          <YAxis tickFormatter={format.number} allowDecimals={false} />
          <Tooltip content={<ChartTooltipContent />} />
          <Legend content={<ChartLegendContent />} />
          <Bar dataKey="previousYear" fill="var(--color-previousYear)" radius={4} />
          <Bar dataKey="selectedYear" fill="var(--color-selectedYear)" radius={4} />
        </BarChart>
      </ChartContainer>
    </ChartCard>
  );
};

const DailyCountries = ({ statistic, charts }: ChartProps) => {
  const { Legend, Pie, PieChart, Tooltip } = charts;
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });

  const countries = statistic.dayByCountry.map((row, index) => ({
    ...row,
    fill: PIE_COLORS[index % PIE_COLORS.length],
  }));

  const config: ChartConfig = Object.fromEntries(countries.map(({ label }) => [label, { label }]));

  return (
    <ChartCard
      title={
        statistic.day
          ? t('charts.dayByCountry', 'Arrivals on {{day}}', { day: statistic.day })
          : t('charts.dayByCountryEmpty', 'Daily arrivals')
      }
      empty={!countries.length}
    >
      <ChartContainer config={config} className="h-96 w-full">
        <PieChart responsive>
          <Pie data={countries} dataKey="count" nameKey="label" outerRadius="75%" />
          <Tooltip content={<ChartTooltipContent hideLabel nameKey="label" />} />
          <Legend content={<ChartLegendContent nameKey="label" className="flex-wrap" />} />
        </PieChart>
      </ChartContainer>
    </ChartCard>
  );
};

const Charts = ({ statistic, charts }: ChartProps) => {
  const { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } = charts;
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });
  const format = useFormat();
  const period = `${statistic.year}-${monthLabel(statistic.month)}`;

  const config: ChartConfig = {
    count: { label: t('charts.touristCount', 'Tourist count'), color: 'var(--chart-2)' },
  };

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <ChartCard
        title={t('charts.yearByCountry', '{{year}} arrivals by country', { year: statistic.year })}
        empty={!statistic.yearByCountry.length}
      >
        <ChartContainer config={config} className="h-80 w-full">
          <BarChart responsive data={statistic.yearByCountry}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" interval={0} angle={-40} textAnchor="end" height={70} />
            <YAxis tickFormatter={format.number} allowDecimals={false} />
            <Tooltip content={<ChartTooltipContent />} />
            <Bar dataKey="count" fill="var(--color-count)" radius={4} />
          </BarChart>
        </ChartContainer>
      </ChartCard>
      <MonthlyComparison statistic={statistic} charts={charts} />
      <ChartCard
        title={t('charts.monthByCountry', 'Arrivals in {{period}}', { period })}
        empty={!statistic.monthByCountry.length}
      >
        <ChartContainer config={config} className="h-96 w-full">
          <BarChart responsive data={statistic.monthByCountry} layout="vertical">
            <CartesianGrid horizontal={false} />
            <XAxis type="number" tickFormatter={format.number} allowDecimals={false} />
            <YAxis type="category" dataKey="label" width={120} interval={0} />
            <Tooltip content={<ChartTooltipContent />} />
            <Bar dataKey="count" fill="var(--color-count)" radius={4} />
          </BarChart>
        </ChartContainer>
      </ChartCard>
      <DailyCountries statistic={statistic} charts={charts} />
    </div>
  );
};

export const TouristCharts = lazy(async () => {
  const { Bar, BarChart, CartesianGrid, Legend, Pie, PieChart, Tooltip, XAxis, YAxis } =
    await import('recharts');

  const charts = { Bar, BarChart, CartesianGrid, Legend, Pie, PieChart, Tooltip, XAxis, YAxis };

  return {
    default: ({ statistic }: { statistic: TouristStatistic }) => (
      <Charts statistic={statistic} charts={charts} />
    ),
  };
});
