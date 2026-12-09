import { Card, useFormat } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { BRANCH_TYPE } from '@/branches/useBranches.ts';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { APPLICATION_TYPE } from '@/registrationReview/types.ts';
import { RecordLinkCell } from '~/components/RecordLinkCell.tsx';
import { CountButton, STATISTIC_DAY } from './membershipRegistrationsSheet.tsx';
import { TableSection } from './membershipTables.tsx';
import type { MembershipBranchStatistic } from './records.ts';

export const BranchTable = ({ statistic }: { statistic: MembershipBranchStatistic }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const format = useFormat();

  const measures = [
    { key: 'registrations', label: t('branches.registrations', 'Registrations') },
    { key: 'members', label: t('branches.members', 'Current members') },
    { key: 'newMembers', label: t('branches.newMembers', 'New members') },
    { key: 'renewals', label: t('branches.renewals', 'Renewals') },
  ] as const;

  return (
    <TableSection
      id="branches"
      title={t('branches.title', 'Branches in {{year}}', { year: statistic.year })}
      heads={[
        { key: 'branch', label: t('branches.branch', 'Branch') },
        ...measures,
        { key: 'paidAmount', label: t('branches.paidAmount', 'Paid') },
        { key: 'lastPaidAt', label: t('branches.lastPaidAt', 'Last payment') },
      ]}
      rows={statistic.branches.map((branch) => ({
        key: branch.id,
        cells: [
          <RecordLinkCell key="branch" contentType={BRANCH_TYPE} id={branch.id}>
            {branch.name}
          </RecordLinkCell>,
          ...measures.map(({ key, label }) => (
            <CountButton
              key={key}
              value={branch[key]}
              title={`${label} · ${branch.name}`}
              count={{ kind: 'branch', branchId: branch.id, measure: key }}
            />
          )),
          `${format.number(branch.paidAmount)} ₮`,
          branch.lastPaidAt ? format.date(branch.lastPaidAt, STATISTIC_DAY) : '—',
        ],
      }))}
      empty={t('branches.empty', 'No branches yet.')}
    />
  );
};

export const OverlapCards = ({ statistic }: { statistic: MembershipBranchStatistic }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const format = useFormat();

  const labels = [
    t('overlaps.none', 'Members in no branch'),
    t('overlaps.one', 'Members in 1 branch'),
    t('overlaps.two', 'Members in 2 branches'),
    t('overlaps.three', 'Members in 3 branches'),
  ];

  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {labels.map((label, size) => (
        <Card key={label}>
          <Card.Header>
            <Card.Description>{label}</Card.Description>
          </Card.Header>
          <Card.Content>
            <div className="text-2xl font-semibold tabular-nums">
              {format.number(
                statistic.members.filter((member) => member.branchIds.length === size).length,
              )}
            </div>
          </Card.Content>
        </Card>
      ))}
    </div>
  );
};

export const OverlapTable = ({ statistic }: { statistic: MembershipBranchStatistic }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const { t: tMto } = useTranslation('mto');
  const labels = useRegistrationTypeLabels();
  const names = new Map(statistic.branches.map((branch) => [branch.id, branch.name]));

  return (
    <TableSection
      id="branch-overlap"
      title={t('overlaps.title', 'Members in more than one branch')}
      heads={[
        { key: 'member', label: t('overlaps.member', 'Member') },
        { key: 'membershipType', label: t('overlaps.membershipType', 'Membership type') },
        { key: 'branches', label: t('overlaps.branches', 'Branches') },
      ]}
      rows={statistic.members
        .filter((member) => member.branchIds.length > 1)
        .map((member) => ({
          key: member.id,
          cells: [
            <RecordLinkCell key="member" contentType={APPLICATION_TYPE} id={member.id}>
              {member.displayName || tMto('application.title', 'Membership application')}
            </RecordLinkCell>,
            labels[member.membershipTypeId],
            member.branchIds.flatMap((id) => names.get(id) ?? []).join(', '),
          ],
        }))}
      empty={t('overlaps.empty', 'No member is in more than one branch.')}
      numeric={false}
    />
  );
};

export const CoverageTable = ({ statistic }: { statistic: MembershipBranchStatistic }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const { t: tMto } = useTranslation('mto');
  const format = useFormat();
  const covered = t('coverage.covered', 'Covered');
  const total = statistic.members.reduce((sum, member) => sum + member.branchIds.length, 0);

  return (
    <TableSection
      id="branch-coverage"
      title={t('coverage.title', 'Branch coverage of current members')}
      heads={[
        { key: 'member', label: t('coverage.member', 'Member') },
        ...statistic.branches.map((branch) => ({ key: branch.id, label: branch.name })),
        { key: 'total', label: t('coverage.total', 'Total') },
      ]}
      rows={statistic.members.map((member) => ({
        key: member.id,
        cells: [
          <RecordLinkCell key="member" contentType={APPLICATION_TYPE} id={member.id}>
            {member.displayName || tMto('application.title', 'Membership application')}
          </RecordLinkCell>,
          ...statistic.branches.map((branch) =>
            member.branchIds.includes(branch.id) ? covered : '—',
          ),
          format.number(member.branchIds.length),
        ],
      }))}
      total={[
        t('coverage.total', 'Total'),
        ...statistic.branches.map((branch) => format.number(branch.members)),
        format.number(total),
      ]}
      empty={t('coverage.empty', 'No current members.')}
    />
  );
};
