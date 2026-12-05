import { useQuery } from '@tanstack/react-query';
import { Badge, PageContainer, ScrollArea, Skeleton } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  REGISTRATION_TYPE_ICONS,
  type RegistrationMembershipTypeId,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import { MembershipReport } from '@/membershipStatistics/membershipReport.tsx';
import { ContentPageHeader } from '~/components/ContentPageHeader.tsx';
import { orpc } from '~/orpc.ts';
import { useRegistrationEditor } from './RegistrationEditor.tsx';
import {
  applicationCount,
  type ApplicationSummaryRow,
  useApplicationSummary,
  useQueueGroupLabels,
} from './queueSummary.ts';
import { REGISTRATION_QUEUES, registrationQueuePath, registrationStagePath } from './queueLinks.ts';
import { useStatusLabels } from './types.ts';

const approvalStages = ['admin_pending', 'ceo_pending'] as const;
const groups = ['company', 'customer'] as const;
const membershipTypes = Object.values(REGISTRATION_MEMBERSHIP_TYPE_IDS).flat();

const QueueCard = ({
  id,
  label,
  count,
  to,
}: {
  id: RegistrationMembershipTypeId;
  label: string;
  count: number;
  to: string;
}) => {
  const Icon = REGISTRATION_TYPE_ICONS[id];

  return (
    <Link
      to={to}
      className="flex flex-col gap-4 rounded-lg border bg-background p-4 transition-colors hover:bg-accent"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Icon className="size-4" />
        </span>
        <span className="line-clamp-2 min-w-0 text-sm font-medium leading-snug" title={label}>
          {label}
        </span>
      </div>
      <span className="text-2xl font-semibold tabular-nums">{count}</span>
    </Link>
  );
};

const AwaitingApprovals = ({ rows }: { rows: ApplicationSummaryRow[] }) => {
  const { t } = useTranslation('mto');
  const labels = useRegistrationTypeLabels();
  const statuses = useStatusLabels();

  const awaiting = membershipTypes.flatMap((type) => {
    const counts = approvalStages
      .map((stage) => ({ stage, count: applicationCount(rows, type, stage) }))
      .filter(({ count }) => count > 0);

    return counts.length ? [{ type, counts }] : [];
  });

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-semibold text-muted-foreground">
        {t('application.awaiting-approval', 'Awaiting approval')}
      </h2>
      {awaiting.length ? (
        <ul className="divide-y rounded-lg border bg-background">
          {awaiting.map(({ type, counts }) => (
            <li
              key={type}
              className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm"
            >
              <Link to={registrationQueuePath(type)} className="font-medium hover:underline">
                {labels[type]}
              </Link>
              <div className="flex flex-wrap gap-2">
                {counts.map(({ stage, count }) => (
                  <Link
                    key={stage}
                    to={registrationStagePath(type, stage)}
                    className="hover:underline"
                  >
                    <Badge variant="secondary">
                      {statuses[stage]} <span className="tabular-nums">{count}</span>
                    </Badge>
                  </Link>
                ))}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t('application.no-awaiting-approval', 'No applications awaiting approval')}
        </p>
      )}
    </section>
  );
};

export const RegistrationOverview = () => {
  const { t } = useTranslation('mto');
  const labels = useRegistrationTypeLabels();
  const groupLabels = useQueueGroupLabels();
  const { data: rows = [], error, isPending } = useApplicationSummary();
  const { setSelected } = useRegistrationEditor();
  const access = useQuery(orpc.registrations.access.queryOptions({ input: {} }));

  return (
    <PageContainer>
      <ContentPageHeader
        items={[
          {
            label: t('registrations', 'Registrations'),
            to: REGISTRATION_QUEUES,
          },
        ]}
        add={
          access.data?.canManage
            ? {
                label: t('application.add-registration', 'Add registration'),
                onClick: () => setSelected('new'),
              }
            : undefined
        }
      />
      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col gap-8 p-6">
          {error && (
            <p role="alert" className="text-sm text-destructive-text">
              {error.message}
            </p>
          )}
          {isPending && <Skeleton className="h-28 w-full" />}
          {!isPending && !error && (
            <>
              <AwaitingApprovals rows={rows} />
              {groups.map((group) => (
                <section key={group} className="flex flex-col gap-3">
                  <h2 className="text-sm font-semibold text-muted-foreground">
                    {groupLabels[group]}
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {REGISTRATION_MEMBERSHIP_TYPE_IDS[group].map((type) => (
                      <QueueCard
                        key={type}
                        id={type}
                        label={labels[type]}
                        to={registrationQueuePath(type)}
                        count={applicationCount(rows, type)}
                      />
                    ))}
                  </div>
                </section>
              ))}
              <MembershipReport />
            </>
          )}
        </div>
      </ScrollArea>
    </PageContainer>
  );
};
