import { IconHome } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Empty, PageContainer, Spinner, useFormat, useOpenRecord } from 'erxes-ui';
import { useQueryStates } from 'nuqs';
import { useTranslation } from 'react-i18next';
import { BranchEventTable } from '@/events/BranchEventTable.tsx';
import { EVENT_TYPE, useEventAccess } from '@/events/useEvents.ts';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { ContentPageHeader } from '~/components/ContentPageHeader.tsx';
import { orpc } from '~/orpc.ts';
import { MembershipReport } from './membershipReport.tsx';
import { reportDays } from './membershipReportDate.tsx';
import { TableSection } from './membershipTables.tsx';

const MY_BRANCH_PATH = '/mto/my-branch';

const BranchMembers = ({ year }: { year?: number }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const { t: tMto } = useTranslation('mto');
  const format = useFormat();
  const types = useRegistrationTypeLabels();

  const summary = useQuery(
    orpc.membershipStatistics.branchSummary.queryOptions({ input: { year } }),
  );

  if (summary.isPending) return <Spinner area="lg" />;

  if (summary.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {summary.error.message}
      </p>
    );
  }

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <TableSection
        id="my-branches"
        title={t('branches.title', 'Branches in {{year}}', { year: summary.data.year })}
        heads={[
          { key: 'branch', label: t('branches.branch', 'Branch') },
          { key: 'members', label: t('branches.members', 'Current members') },
          { key: 'newMembers', label: t('branches.newMembers', 'New members') },
          { key: 'renewals', label: t('branches.renewals', 'Renewals') },
          { key: 'paidAmount', label: t('branches.paidAmount', 'Paid') },
        ]}
        rows={summary.data.branches.map((branch) => ({
          key: branch.id,
          cells: [
            branch.name,
            format.number(branch.members),
            format.number(branch.newMembers),
            format.number(branch.renewals),
            `${format.number(branch.paidAmount)} ₮`,
          ],
        }))}
      />
      <TableSection
        id="my-branch-members"
        title={t('panel.memberList', 'Current members')}
        numeric={false}
        heads={[
          { key: 'name', label: tMto('name', 'Name') },
          { key: 'type', label: t('tables.membershipType', 'Membership type') },
        ]}
        rows={summary.data.members.map((member) => ({
          key: member.id,
          cells: [member.displayName, types[member.membershipTypeId]],
        }))}
        empty={t('panel.noMembers', 'This branch has no current members.')}
      />
    </div>
  );
};

export const MyBranchPage = () => {
  const { t } = useTranslation('mto');
  const { openNew } = useOpenRecord();
  const access = useEventAccess();
  const [{ reportFrom, reportTo }] = useQueryStates(reportDays);
  const day = reportFrom ?? reportTo;
  const year = day ? Number(day.slice(0, 4)) : null;
  const branches = access.data?.managedBranches ?? [];

  return (
    <PageContainer>
      <ContentPageHeader
        items={[{ label: t('my-branch', 'My branch'), to: MY_BRANCH_PATH, icon: IconHome }]}
        add={
          access.data?.canManage
            ? {
                label: t('add-private-event', 'Add private event'),
                onClick: () => openNew(EVENT_TYPE, { visibility: 'branch_members' }),
              }
            : undefined
        }
      />
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4">
        {access.isPending && <Spinner area="lg" />}
        {access.isError && (
          <p role="alert" className="text-sm text-destructive">
            {access.error.message}
          </p>
        )}
        {access.data && !branches.length && (
          <Empty>
            <Empty.Header>
              <Empty.Title>{t('my-branch-none', 'No branch association yet')}</Empty.Title>
              <Empty.Description>
                {t(
                  'my-branch-none-description',
                  'An MTO administrator adds you as the manager of a branch association in MTO settings.',
                )}
              </Empty.Description>
            </Empty.Header>
          </Empty>
        )}
        {!!branches.length && (
          <>
            <h1 className="text-base font-semibold">
              {branches.map(({ name }) => name).join(', ')}
            </h1>
            <MembershipReport
              branchOptions={branches.map(({ id, name }) => ({ value: id, label: name }))}
            />
            <BranchMembers year={year ?? undefined} />
            <BranchEventTable year={year ?? undefined} />
          </>
        )}
      </div>
    </PageContainer>
  );
};
