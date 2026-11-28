import { Card, Table, useFormat } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { useStaffStatusLabels, useStatusLabels } from '@/registrationReview/types.ts';
import { monthLabel } from '@/touristStatistics/records.ts';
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

export const TableSection = ({
  title,
  heads,
  rows,
  total,
  empty,
  numeric = true,
}: {
  title: string;
  heads: { key: string; label: string }[];
  rows: { key: string; cells: ReactNode[] }[];
  total?: ReactNode[];
  empty?: string;
  numeric?: boolean;
}) => {
  const isEnd = (index: number) => numeric && index > 0;

  return (
    <Card className="min-w-0">
      <Card.Header>
        <Card.Title>{title}</Card.Title>
      </Card.Header>
      <Card.Content className="overflow-x-auto">
        {!rows.length && empty ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <Table className="table-auto">
            <Table.Header>
              <Table.Row>
                {heads.map((head, index) => (
                  <Table.Head key={head.key} className={isEnd(index) ? 'text-right' : undefined}>
                    {head.label}
                  </Table.Head>
                ))}
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {rows.map((row) => (
                <Table.Row key={row.key}>
                  {heads.map((head, index) => (
                    <Table.Cell
                      key={head.key}
                      inset="x"
                      numeric
                      className={isEnd(index) ? 'text-right' : undefined}
                    >
                      {row.cells[index]}
                    </Table.Cell>
                  ))}
                </Table.Row>
              ))}
              {total ? (
                <Table.Row variant="total">
                  {heads.map((head, index) => (
                    <Table.Cell key={head.key} className={isEnd(index) ? 'text-right' : undefined}>
                      {total[index]}
                    </Table.Cell>
                  ))}
                </Table.Row>
              ) : null}
            </Table.Body>
          </Table>
        )}
      </Card.Content>
    </Card>
  );
};

export const StatusTable = ({ statistic }: { statistic: MembershipStatistic }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const format = useFormat();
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

  const cellsOf = (month: number | null) => [
    ...statuses.map((status) => format.number(countOf(month, status))),
    format.number(countOf(month, null)),
  ];

  return (
    <TableSection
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

  const cellsOf = (month: Omit<MembershipStatistic['months'][number], 'month'>) => [
    format.number(month.joiningCount),
    `${format.number(month.joiningAmount)} ₮`,
    format.number(month.renewalCount),
    `${format.number(month.renewalAmount)} ₮`,
  ];

  const total = {
    joiningCount: sumOf(statistic.months, 'joiningCount'),
    joiningAmount: sumOf(statistic.months, 'joiningAmount'),
    renewalCount: sumOf(statistic.months, 'renewalCount'),
    renewalAmount: sumOf(statistic.months, 'renewalAmount'),
  };

  return (
    <TableSection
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
        cells: [monthLabel(month.month), ...cellsOf(month)],
      }))}
      total={[t('tables.total', 'Total'), ...cellsOf(total)]}
    />
  );
};

export const MembershipTypeTable = ({ statistic }: { statistic: MembershipStatistic }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const format = useFormat();
  const labels = useRegistrationTypeLabels();

  return (
    <TableSection
      title={t('tables.membershipTypes', 'Current members by membership type')}
      heads={[
        { key: 'membershipType', label: t('tables.membershipType', 'Membership type') },
        { key: 'members', label: t('tables.members', 'Members') },
      ]}
      rows={statistic.byMembershipType.map(({ membershipTypeId, count }) => ({
        key: membershipTypeId,
        cells: [labels[membershipTypeId], format.number(count)],
      }))}
      total={[t('tables.total', 'Total'), format.number(statistic.members)]}
      empty={t('tables.noMembers', 'No current members.')}
    />
  );
};
