import { useQuery } from '@tanstack/react-query';
import { Card, Skeleton, useFormat } from 'erxes-ui';
import { useQueryStates } from 'nuqs';
import { useTranslation } from 'react-i18next';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { CsvExportButton } from '@/registrationReview/RegistrationExport.tsx';
import { orpc } from '~/orpc.ts';
import { reportPeriodOf } from './membershipReportDate.tsx';
import { type BranchOption, ReportFilterBar, reportParams } from './membershipReportFilter.tsx';
import { MembershipReportTable, reportLines, useReportLabels } from './membershipReportTable.tsx';
import { ReportStatuses } from './membershipReportStatuses.tsx';
import type { MembershipReport as Report } from './records.ts';

const YearCards = ({ report }: { report: Report }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipReport' });
  const format = useFormat();
  const { year, from, to, totals } = report;
  const ranged = from !== null || to !== null;
  const days = { from: from ?? '…', to: to ?? '…' };

  const cards = [
    {
      label: ranged
        ? t('cards.paidRange', 'Fees paid {{from}} – {{to}}', days)
        : t('cards.paid', 'Fees paid in {{year}}', { year }),
      value: `${format.number(totals.paidAmount)} ₮`,
    },
    {
      label: ranged
        ? t('cards.joiningRange', 'Joining fees {{from}} – {{to}}', days)
        : t('cards.joining', 'Joining fees in {{year}}', { year }),
      value: `${format.number(totals.joiningAmount)} ₮`,
    },
    {
      label: ranged
        ? t('cards.joinedRange', 'Members joined {{from}} – {{to}}', days)
        : t('cards.joined', 'Members joined in {{year}}', { year }),
      value: format.number(totals.joinedCount),
    },
  ];

  return (
    <div className="grid gap-3 md:grid-cols-3">
      {cards.map(({ label, value }) => (
        <Card key={label}>
          <Card.Header>
            <Card.Description>{label}</Card.Description>
          </Card.Header>
          <Card.Content>
            <div className="text-2xl font-semibold tabular-nums">{value}</div>
          </Card.Content>
        </Card>
      ))}
    </div>
  );
};

const ReportExport = ({ report, title }: { report: Report; title: string }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipReport' });
  const typeLabels = useRegistrationTypeLabels();
  const { kinds, issueText } = useReportLabels();

  const period =
    report.from || report.to
      ? `${report.from ?? ''}_${report.to ?? ''}`
      : report.month
        ? `${report.year}-${String(report.month).padStart(2, '0')}`
        : report.year;

  return (
    <CsvExportButton
      filename={`mto-membership-report-${period}.csv`}
      label={t('export', 'Download CSV')}
      headings={[
        title,
        t('columns.membershipType', 'Membership type'),
        t('columns.kind', 'New or renewal'),
        t('columns.approvedCount', 'Approved'),
        t('columns.unitFee', 'Fee'),
        t('columns.approvedAmount', 'Approved amount'),
        t('columns.pendingCount', 'Pending'),
        t('columns.amountDue', 'Amount due'),
        t('columns.issueCount', 'Rejected or held'),
        t('columns.reasons', 'Reasons'),
      ]}
      loadRows={() =>
        Promise.resolve(
          reportLines(report).map((line) => [
            '',
            typeLabels[line.membershipTypeId],
            kinds[line.kind],
            line.approvedCount,
            line.unitFee,
            line.approvedAmount,
            line.pendingCount,
            line.pendingAmount,
            line.issueCount,
            line.issues.map(issueText).join('\n'),
          ]),
        )
      }
    />
  );
};

export const MembershipReport = ({ branchOptions }: { branchOptions?: BranchOption[] }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipReport' });
  const [filters] = useQueryStates(reportParams);

  const report = useQuery(
    orpc.membershipStatistics.report.queryOptions({
      input: {
        ...reportPeriodOf(filters),
        membershipTypeId: filters.reportType ?? undefined,
        branchId: filters.reportBranch ?? undefined,
        contactType: filters.reportContact ?? undefined,
        status: filters.reportStatus ?? undefined,
        branchCategory: filters.reportCategory ?? undefined,
        kind: filters.reportKind ?? undefined,
      },
    }),
  );

  const data = report.data;

  const title =
    data?.from || data?.to
      ? t('title.range', 'Membership report, {{from}} – {{to}}', {
          from: data.from ?? '…',
          to: data.to ?? '…',
        })
      : data?.month
        ? t('title.month', 'Membership report, {{year}} month {{month}}', data)
        : t('title.year', 'Membership report, {{year}}', { year: data?.year });

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-sm font-semibold text-muted-foreground">
        {t('heading', 'Membership report')}
      </h2>
      <ReportFilterBar branchOptions={branchOptions}>
        {data && <ReportExport report={data} title={title} />}
      </ReportFilterBar>
      {report.isError && (
        <p role="alert" className="text-sm text-destructive-text">
          {report.error.message}
        </p>
      )}
      {report.isPending && <Skeleton className="h-64 w-full" />}
      {data && (
        <>
          <YearCards report={data} />
          <ReportStatuses report={data} />
          <MembershipReportTable title={title} report={data} />
        </>
      )}
    </section>
  );
};
