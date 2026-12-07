import { Card, Table, useFormat } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { RegistrationStatusDot } from '@/registrationReview/RegistrationStatusCell.tsx';
import { type StaffRegistrationStatus, useStaffStatusLabels } from '@/registrationReview/types.ts';
import type { MembershipReport } from './records.ts';

const statuses: StaffRegistrationStatus[] = [
  'active',
  'expired',
  'materials_ended',
  'pending',
  'suspended',
];

const statusCount = (
  report: MembershipReport,
  status: StaffRegistrationStatus | null,
  typeId: string | null,
) =>
  report.statuses.reduce(
    (total, row) =>
      (status === null || row.status === status) &&
      (typeId === null || row.membershipTypeId === typeId)
        ? total + row.count
        : total,
    0,
  );

/** Renewals paid in the report's period: not a status, so outside the total. */
const renewalCount = (report: MembershipReport, typeId: string | null) =>
  report.rows.reduce(
    (total, row) =>
      row.kind === 'renewal' && (typeId === null || row.membershipTypeId === typeId)
        ? total + row.approvedCount
        : total,
    0,
  );

export const ReportStatuses = ({ report }: { report: MembershipReport }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipReport' });
  const format = useFormat();
  const labels = useStaffStatusLabels();
  const typeLabels = useRegistrationTypeLabels();

  const countOf = (status: StaffRegistrationStatus | null, typeId: string | null) =>
    statusCount(report, status, typeId);

  const renewalsOf = (typeId: string | null) => renewalCount(report, typeId);

  return (
    <Card className="min-w-0">
      <Card.Header>
        <Card.Title>{t('statuses.title', 'Current status')}</Card.Title>
        <Card.Description>
          {t(
            'statuses.note',
            'Counts every registration by its status today. Renewals are those paid in the chosen period.',
          )}
        </Card.Description>
      </Card.Header>
      <Card.Content className="overflow-x-auto">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-4">
            {statuses.map((status) => (
              <div key={status} className="flex items-center gap-2 text-sm">
                <RegistrationStatusDot status={status} />
                <span>{labels[status]}</span>
                <span className="font-semibold tabular-nums">
                  {format.number(countOf(status, null))}
                </span>
              </div>
            ))}
            <div className="flex items-center gap-2 text-sm">
              <span>{t('statuses.renewals', 'Renewals')}</span>
              <span className="font-semibold tabular-nums">{format.number(renewalsOf(null))}</span>
            </div>
          </div>
          <Table className="table-auto">
            <Table.Header>
              <Table.Row>
                <Table.Head>{t('columns.membershipType', 'Membership type')}</Table.Head>
                {statuses.map((status) => (
                  <Table.Head key={status} className="text-right">
                    {labels[status]}
                  </Table.Head>
                ))}
                <Table.Head className="text-right">{t('total', 'Total')}</Table.Head>
                <Table.Head className="text-right">{t('statuses.renewals', 'Renewals')}</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {report.membershipTypes.map(({ membershipTypeId }) => (
                <Table.Row key={membershipTypeId}>
                  <Table.Cell inset="x">{typeLabels[membershipTypeId]}</Table.Cell>
                  {[...statuses, null].map((status) => (
                    <Table.Cell key={status ?? 'total'} inset="x" numeric className="text-right">
                      {format.number(countOf(status, membershipTypeId))}
                    </Table.Cell>
                  ))}
                  <Table.Cell inset="x" numeric className="text-right">
                    {format.number(renewalsOf(membershipTypeId))}
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </div>
      </Card.Content>
    </Card>
  );
};
