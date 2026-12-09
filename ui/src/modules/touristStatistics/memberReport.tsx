import { useQuery } from '@tanstack/react-query';
import { Spinner, useFormat } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { TableSection } from '@/membershipStatistics/membershipTables.tsx';
import { orpc } from '~/orpc.ts';
import { monthLabel } from './records.ts';

type Row = {
  month: number;
  countryCode: string;
  countryName: string;
  source: 'pms' | 'tms' | null;
  count: number;
};

const byCountry = (rows: Row[]) => {
  const totals = new Map<string, { label: string; pms: number; tms: number }>();

  for (const row of rows) {
    const key = row.countryCode || row.countryName.toLowerCase();
    const label = row.countryCode ? `${row.countryName} (${row.countryCode})` : row.countryName;
    const total = totals.get(key) ?? { label, pms: 0, tms: 0 };

    if (row.source === 'tms') total.tms += row.count;
    else total.pms += row.count;

    totals.set(key, total);
  }

  return [...totals.entries()]
    .map(([key, total]) => ({ key, ...total, sum: total.pms + total.tms }))
    .toSorted((a, b) => b.sum - a.sum);
};

const sumOf = (rows: Row[]) => rows.reduce((total, row) => total + row.count, 0);

export const MemberReport = ({ year, month }: { year: number; month: number }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'touristStatistic' });
  const format = useFormat();
  const report = useQuery(orpc.touristStatistics.memberCounts.queryOptions({ input: { year } }));

  if (report.isPending) return <Spinner area="lg" />;

  if (report.isError)
    return (
      <p role="alert" className="text-sm text-destructive">
        {report.error.message}
      </p>
    );

  const monthRows = report.data.rows.filter((row) => row.month === month);
  const countries = byCountry(monthRows);

  return (
    <div className="grid gap-3 xl:grid-cols-2">
      <TableSection
        id="member-tourists"
        title={t('members.title', "Members' PMS and TMS, {{year}}", { year })}
        heads={[
          { key: 'month', label: t('members.month', 'Month') },
          { key: 'pms', label: 'PMS' },
          { key: 'tms', label: 'TMS' },
        ]}
        rows={Array.from({ length: 12 }, (_, index) => index + 1).map((value) => {
          const rows = report.data.rows.filter((row) => row.month === value);

          return {
            key: String(value),
            cells: [
              monthLabel(value),
              format.number(sumOf(rows.filter((row) => row.source !== 'tms'))),
              format.number(sumOf(rows.filter((row) => row.source === 'tms'))),
            ],
          };
        })}
        total={[
          t('members.connected', '{{count}} members connected', {
            count: report.data.linkedMembers,
          }),
          format.number(sumOf(report.data.rows.filter((row) => row.source !== 'tms'))),
          format.number(sumOf(report.data.rows.filter((row) => row.source === 'tms'))),
        ]}
      />
      <TableSection
        id="member-tourist-countries"
        title={t('members.countries', "Members' tourists by country, {{month}}", {
          month: monthLabel(month),
        })}
        heads={[
          { key: 'country', label: t('members.country', 'Country') },
          { key: 'pms', label: 'PMS' },
          { key: 'tms', label: 'TMS' },
          { key: 'sum', label: t('members.total', 'Total') },
        ]}
        rows={countries.map((row) => ({
          key: row.key,
          cells: [
            row.label,
            format.number(row.pms),
            format.number(row.tms),
            format.number(row.sum),
          ],
        }))}
        empty={t('members.empty', 'No member sent counts for this month yet.')}
      />
    </div>
  );
};
