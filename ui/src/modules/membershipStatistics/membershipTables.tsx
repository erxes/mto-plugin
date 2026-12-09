import {
  Card,
  cn,
  RecordTable,
  type RecordTableColumnDef,
  RecordTableInlineCell,
  useFormat,
} from 'erxes-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { useStaffStatusLabels, useStatusLabels } from '@/registrationReview/types.ts';
import { monthLabel } from '@/touristStatistics/records.ts';
import { CountButton } from './membershipRegistrationsSheet.tsx';
import { type MembershipStatistic, sumOf } from './records.ts';

type ListStatus = MembershipStatistic['statuses'][number]['status'];

const statuses: ListStatus[] = [
  'active',
  'expired',
  'materials_ended',
  'pending',
  'suspended',
  'draft',
];

interface TableHead {
  key: string;
  label: string;
  /** Right-aligned; by default every column after the first of a numeric table. */
  numeric?: boolean;
  size?: number;
}

interface TableLine {
  id: string;
  cells: ReactNode[];
  /** The total row starts a group of its own, ruled off from the rows above it. */
  group: 'rows' | 'total';
}

const columnsOf = (heads: TableHead[], numeric: boolean): RecordTableColumnDef<TableLine>[] => [
  { id: 'more', size: 33, header: () => <RecordTable.ColumnSelector />, cell: () => null },
  ...heads.map((head, index): RecordTableColumnDef<TableLine> => ({
    id: head.key,
    size: head.size ?? (index === 0 ? 240 : 140),
    header: () => <RecordTable.InlineHead label={head.label} />,
    cell: ({ row: { original } }) => (
      <RecordTableInlineCell
        className={(head.numeric ?? (numeric && index > 0)) ? 'justify-end' : undefined}
      >
        <span
          className={cn('truncate tabular-nums', original.group === 'total' && 'font-semibold')}
        >
          {original.cells[index]}
        </span>
      </RecordTableInlineCell>
    ),
  })),
];

/**
 * A statistics table in a card: erxes-ui's record table, so a member moves, hides and resizes its
 * columns (kept per `id`), with the total as its last row.
 */
export const TableSection = ({
  id,
  title,
  heads,
  rows,
  total,
  empty,
  numeric = true,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  /** What shows above the table, such as a line of totals. */
  children?: ReactNode;
  heads: TableHead[];
  rows: { key: string; cells: ReactNode[] }[];
  total?: ReactNode[];
  empty?: string;
  numeric?: boolean;
}) => {
  const lines: TableLine[] = [
    ...rows.map((row) => ({ id: row.key, cells: row.cells, group: 'rows' as const })),
    ...(total ? [{ id: 'total', cells: total, group: 'total' as const }] : []),
  ];

  return (
    <Card className="min-w-0">
      <Card.Header>
        <Card.Title>{title}</Card.Title>
        {description && <Card.Description>{description}</Card.Description>}
      </Card.Header>
      <Card.Content className="min-w-0">
        <div className="flex flex-col gap-4">
          {children}
          {!rows.length && empty ? (
            <p className="text-sm text-muted-foreground">{empty}</p>
          ) : (
            <RecordTable.Provider
              columns={columnsOf(heads, numeric)}
              data={lines}
              stickyColumns={['more', heads[0]?.key ?? '']}
              tableId={`mto_statistics_${id}`}
              variant="inset"
            >
              <RecordTable.Scroll className="h-auto">
                <RecordTable>
                  <RecordTable.Header />
                  <RecordTable.Body>
                    <RecordTable.RowList groupBy="group" />
                  </RecordTable.Body>
                </RecordTable>
              </RecordTable.Scroll>
            </RecordTable.Provider>
          )}
        </div>
      </Card.Content>
    </Card>
  );
};

export const StatusTable = ({ statistic }: { statistic: MembershipStatistic }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const staffLabels = useStaffStatusLabels();
  const { draft } = useStatusLabels();
  const labels = { ...staffLabels, draft };

  const countOf = (month: number | null, status: ListStatus | null) =>
    statistic.statuses.reduce(
      (total, row) =>
        (month === null || row.month === month) && (status === null || row.status === status)
          ? total + row.count
          : total,
      0,
    );

  const totalLabel = t('tables.total', 'Total');
  const monthName = (month: number | null) => (month === null ? totalLabel : monthLabel(month));

  const cellsOf = (month: number | null) =>
    [...statuses, null].map((status) => (
      <CountButton
        key={status ?? 'total'}
        value={countOf(month, status)}
        title={`${status ? labels[status] : totalLabel} · ${monthName(month)}`}
        count={{ kind: 'statuses', month: month ?? undefined, status: status ?? undefined }}
      />
    ));

  return (
    <TableSection
      id="statuses"
      title={t('tables.statuses', 'Registrations by status in {{year}}', {
        year: statistic.year,
      })}
      heads={[
        { key: 'month', label: t('tables.month', 'Month') },
        ...statuses.map((status) => ({ key: status, label: labels[status] })),
        { key: 'total', label: t('tables.total', 'Total') },
      ]}
      rows={statistic.months.map(({ month }) => ({
        key: String(month),
        cells: [monthLabel(month), ...cellsOf(month)],
      }))}
      total={[t('tables.total', 'Total'), ...cellsOf(null)]}
    />
  );
};

export const PaymentTable = ({ statistic }: { statistic: MembershipStatistic }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const format = useFormat();

  const totalLabel = t('tables.total', 'Total');

  const cellsOf = (
    month: Omit<MembershipStatistic['months'][number], 'month'>,
    number?: number,
  ) => {
    const name = number === undefined ? totalLabel : monthLabel(number);

    return [
      <CountButton
        key="joining"
        value={month.joiningCount}
        title={`${t('tables.joiningCount', 'Joining payments')} · ${name}`}
        count={{ kind: 'joining', month: number }}
      />,
      `${format.number(month.joiningAmount)} ₮`,
      <CountButton
        key="renewal"
        value={month.renewalCount}
        title={`${t('tables.renewalCount', 'Renewals')} · ${name}`}
        count={{ kind: 'renewal', month: number }}
      />,
      `${format.number(month.renewalAmount)} ₮`,
    ];
  };

  const total = {
    joiningCount: sumOf(statistic.months, 'joiningCount'),
    joiningAmount: sumOf(statistic.months, 'joiningAmount'),
    renewalCount: sumOf(statistic.months, 'renewalCount'),
    renewalAmount: sumOf(statistic.months, 'renewalAmount'),
  };

  return (
    <TableSection
      id="payments"
      title={t('tables.payments', 'Payments in {{year}}', { year: statistic.year })}
      heads={[
        { key: 'month', label: t('tables.month', 'Month') },
        { key: 'joiningCount', label: t('tables.joiningCount', 'Joining payments') },
        { key: 'joiningAmount', label: t('tables.joiningAmount', 'Joining fees') },
        { key: 'renewalCount', label: t('tables.renewalCount', 'Renewals') },
        { key: 'renewalAmount', label: t('tables.renewalAmount', 'Renewal fees') },
      ]}
      rows={statistic.months.map((month) => ({
        key: String(month.month),
        cells: [monthLabel(month.month), ...cellsOf(month, month.month)],
      }))}
      total={[totalLabel, ...cellsOf(total)]}
    />
  );
};

export const MembershipTypeTable = ({ statistic }: { statistic: MembershipStatistic }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const labels = useRegistrationTypeLabels();

  return (
    <TableSection
      id="membership-types"
      title={t('tables.membershipTypes', 'Current members by membership type')}
      heads={[
        { key: 'membershipType', label: t('tables.membershipType', 'Membership type') },
        { key: 'members', label: t('tables.members', 'Members') },
      ]}
      rows={statistic.byMembershipType.map(({ membershipTypeId, count }) => ({
        key: membershipTypeId,
        cells: [
          labels[membershipTypeId],
          <CountButton
            key="members"
            value={count}
            title={`${t('tables.members', 'Members')} · ${labels[membershipTypeId]}`}
            count={{ kind: 'members', membershipTypeId }}
          />,
        ],
      }))}
      total={[
        t('tables.total', 'Total'),
        <CountButton
          key="members"
          value={statistic.members}
          title={t('tables.membershipTypes', 'Current members by membership type')}
          count={{ kind: 'members' }}
        />,
      ]}
      empty={t('tables.noMembers', 'No current members.')}
    />
  );
};
