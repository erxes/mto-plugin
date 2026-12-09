import { useQuery } from '@tanstack/react-query';
import { Spinner, useFormat } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { TableSection } from '@/membershipStatistics/membershipTables.tsx';
import { RecordLinkCell } from '~/components/RecordLinkCell.tsx';
import { orpc } from '~/orpc.ts';
import { EVENT_TYPE, useEventLabels } from './useEvents.ts';

export const BranchEventTable = ({ year }: { year?: number }) => {
  const { t, i18n } = useTranslation('mto');
  const format = useFormat();
  const labels = useEventLabels();
  const summary = useQuery(orpc.events.branchSummary.queryOptions({ input: { year } }));
  const isMn = i18n.language.startsWith('mn');

  if (summary.isPending) return <Spinner area="lg" />;

  if (summary.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {summary.error.message}
      </p>
    );
  }

  return (
    <TableSection
      id="branch-events"
      title={t('branch-events.title', 'Events in {{year}}', { year: summary.data.year })}
      heads={[
        { key: 'event', label: t('event', 'Event') },
        { key: 'startDate', label: t('start-date', 'Start date') },
        { key: 'status', label: t('status', 'Status') },
        { key: 'visibility', label: t('visibility', 'Visibility') },
        { key: 'audience', label: t('branch-events.audience', 'Branch associations') },
        {
          key: 'branches',
          label: t('branch-events.collaborating-branches', 'Collaborating branches'),
        },
        {
          key: 'members',
          label: t('branch-events.collaborating-members', 'Collaborating members'),
        },
      ]}
      rows={summary.data.events.map((event) => ({
        key: event.id,
        cells: [
          <RecordLinkCell key="event" contentType={EVENT_TYPE} id={event.id}>
            {isMn ? event.titleMn : event.titleEn}
          </RecordLinkCell>,
          format.date(event.startDate),
          labels.status[event.status],
          labels.visibility[event.visibility],
          format.number(event.audienceBranches),
          format.number(event.collaboratingBranches),
          format.number(event.collaboratingMembers),
        ],
      }))}
      empty={t('branch-events.empty', 'No events of your branch associations this year.')}
    />
  );
};
