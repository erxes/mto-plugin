import {
  Card,
  type ChartConfig,
  ChartContainer,
  ChartLegendContent,
  ChartTooltipContent,
  useFormat,
} from 'erxes-ui';
import { lazy } from 'react';
import { useTranslation } from 'react-i18next';
import type * as Recharts from 'recharts';
import type { MembershipStatistic } from './records.ts';

type ChartComponents = Pick<
  typeof Recharts,
  'Bar' | 'BarChart' | 'CartesianGrid' | 'Legend' | 'Tooltip' | 'XAxis' | 'YAxis'
>;

interface ChartProps {
  statistic: MembershipStatistic;
  charts: ChartComponents;
}

const GrowthChart = ({ statistic, charts }: ChartProps) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const format = useFormat();
  const { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } = charts;

  const config: ChartConfig = {
    totalMembers: {
      label: t('charts.totalMembers', 'Members joined to date'),
      color: 'var(--muted-foreground)',
    },
    newMembers: { label: t('charts.newMembers', 'New members'), color: 'var(--chart-2)' },
  };

  return (
    <Card className="min-w-0">
      <Card.Header>
        <Card.Title>{t('charts.growth', 'Member growth by year')}</Card.Title>
      </Card.Header>
      <Card.Content>
        {statistic.years.some(({ totalMembers }) => totalMembers > 0) ? (
          <ChartContainer config={config} className="h-80 w-full">
            <BarChart responsive data={statistic.years}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="year" />
              <YAxis
                tickFormatter={(value: number) => format.number(value)}
                allowDecimals={false}
              />
              <Tooltip content={<ChartTooltipContent />} />
              <Legend content={<ChartLegendContent />} />
              <Bar dataKey="totalMembers" fill="var(--color-totalMembers)" radius={4} />
              <Bar dataKey="newMembers" fill="var(--color-newMembers)" radius={4} />
            </BarChart>
          </ChartContainer>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t('charts.empty', 'No member has paid a joining fee yet.')}
          </p>
        )}
      </Card.Content>
    </Card>
  );
};

export const MembershipCharts = lazy(async () => {
  const { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } = await import('recharts');
  const charts = { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis };

  return {
    default: ({ statistic }: { statistic: MembershipStatistic }) => (
      <GrowthChart statistic={statistic} charts={charts} />
    ),
  };
});
