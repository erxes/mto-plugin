import { useFormat } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { useStaffStatusLabels, useStatusLabels } from '@/registrationReview/types.ts';
import { TableSection } from './membershipTables.tsx';
import type { MembershipReport } from './records.ts';

type Kind = MembershipReport['rows'][number]['kind'];

type Issue = MembershipReport['issues'][number];

type MembershipType = MembershipReport['membershipTypes'][number];

const kinds: Kind[] = ['renewal', 'new'];

export interface ReportLine {
  membershipTypeId: MembershipType['membershipTypeId'];
  kind: Kind;
  approvedCount: number;
  unitFee: number;
  approvedAmount: number;
  pendingCount: number;
  pendingAmount: number;
  issueCount: number;
  issues: Issue[];
}

const lineOf = (report: MembershipReport, type: MembershipType, kind: Kind): ReportLine => {
  const rows = report.rows.filter(
    (row) => row.membershipTypeId === type.membershipTypeId && row.kind === kind,
  );

  const sum = (key: 'approvedCount' | 'approvedAmount' | 'pendingCount' | 'pendingAmount') =>
    rows.reduce((total, row) => total + row[key], 0);

  const issues = report.issues.filter(
    (issue) => issue.membershipTypeId === type.membershipTypeId && issue.kind === kind,
  );

  return {
    membershipTypeId: type.membershipTypeId,
    kind,
    approvedCount: sum('approvedCount'),
    unitFee: type.unitFee,
    approvedAmount: sum('approvedAmount'),
    pendingCount: sum('pendingCount'),
    pendingAmount: sum('pendingAmount'),
    issueCount: issues.length,
    issues,
  };
};

export const reportLines = (report: MembershipReport) =>
  report.membershipTypes.flatMap((type) => kinds.map((kind) => lineOf(report, type, kind)));

const totalOf = (lines: ReportLine[], key: Exclude<keyof ReportLine, 'issues'>) =>
  lines.reduce((total, line) => total + Number(line[key]), 0);

export const useReportLabels = () => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipReport' });
  const staffStatuses = useStaffStatusLabels();
  const { rejected } = useStatusLabels();

  const issueStatuses = {
    rejected,
    materials_ended: staffStatuses.materials_ended,
    suspended: staffStatuses.suspended,
  } satisfies Record<Issue['status'], string>;

  return {
    kinds: {
      renewal: t('kinds.renewal', 'Renewal'),
      new: t('kinds.new', 'New'),
    } satisfies Record<Kind, string>,
    issueText: (issue: Issue) =>
      `${issue.displayName}: ${issue.reason ?? issueStatuses[issue.status]}`,
  };
};

export const MembershipReportTable = ({
  title,
  report,
}: {
  title: string;
  report: MembershipReport;
}) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipReport' });
  const format = useFormat();
  const typeLabels = useRegistrationTypeLabels();
  const { kinds: kindLabels, issueText } = useReportLabels();
  const lines = reportLines(report);
  const money = (value: number) => `${format.number(value)} ₮`;

  return (
    <TableSection
      id="membership-report"
      title={title}
      heads={[
        { key: 'membershipType', label: t('columns.membershipType', 'Membership type') },
        { key: 'kind', label: t('columns.kind', 'New or renewal'), numeric: false },
        { key: 'approvedCount', label: t('columns.approvedCount', 'Approved') },
        { key: 'unitFee', label: t('columns.unitFee', 'Fee') },
        { key: 'approvedAmount', label: t('columns.approvedAmount', 'Approved amount') },
        { key: 'pendingCount', label: t('columns.pendingCount', 'Pending') },
        { key: 'amountDue', label: t('columns.amountDue', 'Amount due') },
        { key: 'issueCount', label: t('columns.issueCount', 'Rejected or held') },
        { key: 'reasons', label: t('columns.reasons', 'Reasons'), numeric: false, size: 360 },
      ]}
      rows={lines.map((line) => ({
        key: `${line.membershipTypeId}:${line.kind}`,
        cells: [
          typeLabels[line.membershipTypeId],
          kindLabels[line.kind],
          format.number(line.approvedCount),
          money(line.unitFee),
          money(line.approvedAmount),
          format.number(line.pendingCount),
          money(line.pendingAmount),
          format.number(line.issueCount),
          <span key="reasons" className="truncate" title={line.issues.map(issueText).join('\n')}>
            {line.issues.map(issueText).join('; ')}
          </span>,
        ],
      }))}
      total={[
        t('total', 'Total'),
        '',
        format.number(totalOf(lines, 'approvedCount')),
        '',
        money(totalOf(lines, 'approvedAmount')),
        format.number(totalOf(lines, 'pendingCount')),
        money(totalOf(lines, 'pendingAmount')),
        format.number(totalOf(lines, 'issueCount')),
        '',
      ]}
    />
  );
};
