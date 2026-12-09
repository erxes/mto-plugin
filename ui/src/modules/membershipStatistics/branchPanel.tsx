import { useQuery } from '@tanstack/react-query';
import { PanelField, PanelSection, Spinner, type TRecordSlotProps, useFormat } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { APPLICATION_TYPE } from '@/registrationReview/types.ts';
import { RecordLinkCell } from '~/components/RecordLinkCell.tsx';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { orpc } from '~/orpc.ts';
import { STATISTIC_DAY } from './membershipRegistrationsSheet.tsx';

const BranchMembership = ({ branchId }: { branchId: string }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const { t: tMto } = useTranslation('mto');
  const format = useFormat();
  // Branch managers see the names; only staff who review registrations open them.
  const canOpen = useMtoCan()('registration.view');

  const summary = useQuery(
    orpc.membershipStatistics.branchSummary.queryOptions({ input: { branchId } }),
  );

  if (summary.isPending) return <Spinner area="lg" />;

  if (summary.isError) {
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {summary.error.message}
      </p>
    );
  }

  const { year, members } = summary.data;
  const [branch] = summary.data.branches;

  return (
    <>
      <PanelSection title={t('panel.title', 'Membership in {{year}}', { year })}>
        <PanelField label={t('panel.members', 'Current members')}>
          {format.number(branch?.members ?? 0)}
        </PanelField>
        <PanelField label={t('panel.newMembers', 'New members')}>
          {format.number(branch?.newMembers ?? 0)}
        </PanelField>
        <PanelField label={t('panel.renewals', 'Renewals')}>
          {format.number(branch?.renewals ?? 0)}
        </PanelField>
        <PanelField label={t('panel.paidAmount', 'Paid')}>
          {`${format.number(branch?.paidAmount ?? 0)} ₮`}
        </PanelField>
        <PanelField label={t('panel.lastPaidAt', 'Last payment')}>
          {branch?.lastPaidAt ? format.date(branch.lastPaidAt, STATISTIC_DAY) : '—'}
        </PanelField>
      </PanelSection>
      <PanelSection title={t('panel.memberList', 'Current members')}>
        {members.length ? (
          <div className="flex flex-col">
            {members.map((member) => {
              const name =
                member.displayName || tMto('application.title', 'Membership application');

              return canOpen ? (
                <RecordLinkCell key={member.id} contentType={APPLICATION_TYPE} id={member.id}>
                  {name}
                </RecordLinkCell>
              ) : (
                <span key={member.id} className="px-2 py-1 text-sm">
                  {name}
                </span>
              );
            })}
          </div>
        ) : (
          <p className="px-2 text-sm text-muted-foreground">
            {t('panel.noMembers', 'This branch has no current members.')}
          </p>
        )}
      </PanelSection>
    </>
  );
};

export const BranchMembershipTab = ({ contentId }: TRecordSlotProps) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const can = useMtoCan();

  if (!can('registration.view') && !can('branch_statistics.view')) {
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {t('panel.forbidden', 'You do not have permission to view membership figures.')}
      </p>
    );
  }

  return <BranchMembership branchId={contentId} />;
};
