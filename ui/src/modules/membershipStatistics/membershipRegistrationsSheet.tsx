import { useQuery } from '@tanstack/react-query';
import { Sheet, Spinner, useFormat, useOpenRecord } from 'erxes-ui';
import { useAtom, useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import {
  type RegistrationMembershipTypeId,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import {
  APPLICATION_TYPE,
  useStaffStatusLabels,
  useStatusLabels,
} from '@/registrationReview/types.ts';
import { orpc } from '~/orpc.ts';
import type { StatisticCount } from './records.ts';
import { activeStatisticCountState } from './states.ts';

export const STATISTIC_DAY = 'yyyy.MM.dd';

type Period = {
  year?: number;
  membershipTypeId?: RegistrationMembershipTypeId;
  branchId?: string;
};

export const CountButton = ({
  value,
  title,
  count,
}: {
  value: number;
  title: string;
  count: StatisticCount;
}) => {
  const format = useFormat();
  const open = useSetAtom(activeStatisticCountState);

  if (!value) return <>{format.number(value)}</>;

  return (
    <button
      type="button"
      className="tabular-nums text-primary hover:underline"
      onClick={() => open({ title, count })}
    >
      {format.number(value)}
    </button>
  );
};

const RegistrationList = ({ period, count }: { period: Period; count: StatisticCount }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'membershipStatistic' });
  const format = useFormat();
  const typeLabels = useRegistrationTypeLabels();
  const { draft } = useStatusLabels();
  const statusLabels = { ...useStaffStatusLabels(), draft };
  const { open } = useOpenRecord();
  const close = useSetAtom(activeStatisticCountState);

  const registrations = useQuery(
    orpc.membershipStatistics.registrations.queryOptions({ input: { ...period, count } }),
  );

  if (registrations.isPending) return <Spinner area="lg" />;

  if (registrations.isError) {
    return (
      <p role="alert" className="p-4 text-sm text-destructive">
        {registrations.error.message}
      </p>
    );
  }

  const { items, truncated } = registrations.data;

  return (
    <Sheet.Content className="overflow-y-auto">
      <ul className="flex flex-col divide-y">
        {items.map((row) => {
          const day = row.renewedAt ?? row.paidAt;

          return (
            <li key={row.id}>
              <button
                type="button"
                className="flex w-full flex-col gap-0.5 px-4 py-2.5 text-left hover:bg-muted"
                onClick={() => {
                  close(null);
                  open({ contentType: APPLICATION_TYPE, contentId: row.id });
                }}
              >
                <span className="truncate font-medium">{row.displayName}</span>
                <span className="text-xs text-muted-foreground">
                  {[
                    typeLabels[row.membershipTypeId],
                    statusLabels[row.status],
                    day ? format.date(day, STATISTIC_DAY) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {truncated && (
        <p className="p-4 text-xs text-muted-foreground">
          {t('records.truncated', 'Showing the first {{count}}.', { count: items.length })}
        </p>
      )}
    </Sheet.Content>
  );
};

export const MembershipRegistrationsSheet = ({ period }: { period: Period }) => {
  const [active, setActive] = useAtom(activeStatisticCountState);

  return (
    <Sheet
      open={!!active}
      onOpenChange={(open) => {
        if (!open) setActive(null);
      }}
    >
      <Sheet.View>
        {active && (
          <>
            <Sheet.Header>
              <Sheet.Title>{active.title}</Sheet.Title>
              <Sheet.Close />
            </Sheet.Header>
            <RegistrationList period={period} count={active.count} />
          </>
        )}
      </Sheet.View>
    </Sheet>
  );
};
