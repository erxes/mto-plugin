import { Card, Table, useFormat } from 'erxes-ui';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { useStaffStatusLabels, useStatusLabels } from '@/registrationReview/types.ts';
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

const ReportHeader = () => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipReport' });

  return (
    <Table.Header ruled>
      <Table.Row>
        <Table.Head rowSpan={2} colSpan={2}>
          {t('columns.membershipType', 'Membership type')}
        </Table.Head>
        <Table.Head colSpan={3} className="text-center">
          {t('columns.approved', 'Approved')}
        </Table.Head>
        <Table.Head colSpan={2} className="text-center">
          {t('columns.pending', 'Pending')}
        </Table.Head>
        <Table.Head colSpan={2} className="text-center">
          {t('columns.issues', 'Rejected or held')}
        </Table.Head>
      </Table.Row>
      <Table.Row>
        <Table.Head className="text-right">{t('columns.count', 'Count')}</Table.Head>
        <Table.Head className="text-right">{t('columns.unitFee', 'Fee')}</Table.Head>
        <Table.Head className="text-right">{t('columns.amount', 'Amount')}</Table.Head>
        <Table.Head className="text-right">{t('columns.count', 'Count')}</Table.Head>
        <Table.Head className="text-right">{t('columns.amountDue', 'Amount due')}</Table.Head>
        <Table.Head className="text-right">{t('columns.count', 'Count')}</Table.Head>
        <Table.Head>{t('columns.reasons', 'Reasons')}</Table.Head>
      </Table.Row>
    </Table.Header>
  );
};

const LineCells = ({ line }: { line: ReportLine }) => {
  const format = useFormat();
  const { issueText } = useReportLabels();
  const money = (value: number) => `${format.number(value)} ₮`;

  return (
    <>
      <Table.Cell numeric className="text-right">
        {format.number(line.approvedCount)}
      </Table.Cell>
      <Table.Cell numeric tone="muted" className="text-right">
        {money(line.unitFee)}
      </Table.Cell>
      <Table.Cell numeric className="text-right">
        {money(line.approvedAmount)}
      </Table.Cell>
      <Table.Cell numeric className="text-right">
        {format.number(line.pendingCount)}
      </Table.Cell>
      <Table.Cell numeric className="text-right">
        {money(line.pendingAmount)}
      </Table.Cell>
      <Table.Cell numeric className="text-right">
        {format.number(line.issueCount)}
      </Table.Cell>
      <Table.Cell text="sm" className="max-w-96 whitespace-normal">
        {line.issues.map((issue) => (
          <p key={issue.id}>{issueText(issue)}</p>
        ))}
      </Table.Cell>
    </>
  );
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
  const { kinds: kindLabels } = useReportLabels();
  const lines = reportLines(report);
  const money = (value: number) => `${format.number(value)} ₮`;

  return (
    <Card className="min-w-0">
      <Card.Header>
        <Card.Title>{title}</Card.Title>
      </Card.Header>
      <Card.Content className="overflow-x-auto">
        <Table variant="grid" className="table-auto">
          <ReportHeader />
          <Table.Body>
            {report.membershipTypes.map((type) => (
              <Fragment key={type.membershipTypeId}>
                {kinds.map((kind, index) => {
                  const line = lines.find(
                    (item) => item.membershipTypeId === type.membershipTypeId && item.kind === kind,
                  );

                  return (
                    <Table.Row key={kind} groupStart={index === 0}>
                      {index === 0 && (
                        <Table.Cell rowSpan={kinds.length}>
                          {typeLabels[type.membershipTypeId]}
                        </Table.Cell>
                      )}
                      <Table.Cell tone="muted">{kindLabels[kind]}</Table.Cell>
                      {line && <LineCells line={line} />}
                    </Table.Row>
                  );
                })}
              </Fragment>
            ))}
            <Table.Row variant="total">
              <Table.Cell colSpan={2}>{t('total', 'Total')}</Table.Cell>
              <Table.Cell className="text-right">
                {format.number(totalOf(lines, 'approvedCount'))}
              </Table.Cell>
              <Table.Cell />
              <Table.Cell className="text-right">
                {money(totalOf(lines, 'approvedAmount'))}
              </Table.Cell>
              <Table.Cell className="text-right">
                {format.number(totalOf(lines, 'pendingCount'))}
              </Table.Cell>
              <Table.Cell className="text-right">
                {money(totalOf(lines, 'pendingAmount'))}
              </Table.Cell>
              <Table.Cell className="text-right">
                {format.number(totalOf(lines, 'issueCount'))}
              </Table.Cell>
              <Table.Cell />
            </Table.Row>
          </Table.Body>
        </Table>
      </Card.Content>
    </Card>
  );
};
