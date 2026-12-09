import { useFormat } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { RegistrationStatusDot } from '@/registrationReview/RegistrationStatusCell.tsx';
import { type StaffRegistrationStatus, useStaffStatusLabels } from '@/registrationReview/types.ts';
import { TableSection } from './membershipTables.tsx';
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

  const cellsOf = (typeId: string | null) => [
    ...statuses.map((status) => format.number(statusCount(report, status, typeId))),
    format.number(renewalCount(report, typeId)),
  ];

  return (
    <TableSection
      id="report-statuses"
      title={t('statuses.title', 'Current status')}
      description={t(
        'statuses.note',
        'Counts every registration by its status today. Renewals are those paid in the chosen period.',
      )}
      heads={[
        { key: 'membershipType', label: t('columns.membershipType', 'Membership type') },
        ...statuses.map((status) => ({ key: status, label: labels[status] })),
        { key: 'renewals', label: t('statuses.renewals', 'Renewals') },
      ]}
      rows={report.membershipTypes.map(({ membershipTypeId }) => ({
        key: membershipTypeId,
        cells: [typeLabels[membershipTypeId], ...cellsOf(membershipTypeId)],
      }))}
      total={[t('total', 'Total'), ...cellsOf(null)]}
    >
      <div className="flex flex-wrap gap-4">
        {statuses.map((status) => (
          <div key={status} className="flex items-center gap-2 text-sm">
            <RegistrationStatusDot status={status} />
            <span>{labels[status]}</span>
            <span className="font-semibold tabular-nums">
              {format.number(statusCount(report, status, null))}
            </span>
          </div>
        ))}
        <div className="flex items-center gap-2 text-sm">
          <span>{t('statuses.renewals', 'Renewals')}</span>
          <span className="font-semibold tabular-nums">
            {format.number(renewalCount(report, null))}
          </span>
        </div>
      </div>
    </TableSection>
  );
};
