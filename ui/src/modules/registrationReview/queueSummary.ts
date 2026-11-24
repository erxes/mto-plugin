import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { ContactType } from '@/contacts/useContacts.ts';
import { orpc } from '~/orpc.ts';

export const useApplicationSummary = ({
  linkedOnly,
  enabled = true,
}: { linkedOnly?: boolean; enabled?: boolean } = {}) =>
  useQuery(
    orpc.registrations.summary.queryOptions({
      input: linkedOnly ? { linkedOnly } : {},
      enabled,
    }),
  );

export type ApplicationSummaryRow = NonNullable<
  ReturnType<typeof useApplicationSummary>['data']
>[number];

export const applicationCount = (
  rows: ApplicationSummaryRow[],
  type: string,
  status?: ApplicationSummaryRow['status'],
) =>
  rows.reduce(
    (total, row) =>
      total + (row.membershipTypeId === type && (!status || row.status === status) ? row.total : 0),
    0,
  );

export const useQueueGroupLabels = () => {
  const { t } = useTranslation('mto');

  return {
    company: t('application.organization-queues', 'Organization applications'),
    customer: t('application.individual-queues', 'Individual applications'),
  } satisfies Record<ContactType, string>;
};
