import { useQuery } from '@tanstack/react-query';
import { Input, Spinner, useFormat } from 'erxes-ui';
import { useDeferredValue, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { orpc } from '~/orpc.ts';
import { LinkActions, useLinkStatusLabels } from './ContactLinkSection.tsx';
import { useRegistrationTypeLabels } from './useContacts.ts';

interface WorkspaceRow {
  workspaceUrl: string | null;
  provisionState: 'provisioning' | 'provisioned' | 'failed' | null;
  provisionError: string | null;
}

const WorkspaceLine = ({ row }: { row: WorkspaceRow }) => {
  const { t } = useTranslation('mto');

  if (!row.workspaceUrl) return null;

  const states = {
    provisioning: t('workspace.provisioning', 'Workspace being connected'),
    provisioned: t('workspace.provisioned', 'Workspace connected'),
    failed: t('workspace.failed', 'Workspace not connected'),
  };

  return (
    <p className="text-xs text-muted-foreground">
      {row.workspaceUrl}
      {row.provisionState && ` · ${states[row.provisionState]}`}
      {row.provisionState === 'failed' && row.provisionError && `: ${row.provisionError}`}
    </p>
  );
};

export const ContactLinksSettings = () => {
  const { t } = useTranslation('mto');
  const format = useFormat();
  const can = useMtoCan();
  const statuses = useLinkStatusLabels();
  const types = useRegistrationTypeLabels();

  const [search, setSearch] = useState('');
  const deferred = useDeferredValue(search.trim());

  const links = useQuery(
    orpc.companies.links.queryOptions({ input: { search: deferred || undefined } }),
  );

  return (
    <section className="space-y-4 rounded-lg border bg-background p-5">
      <div className="space-y-1">
        <h2 className="text-base font-semibold">
          {t('link.settings-title', 'PMS / TMS connections')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t(
            'link.settings-description',
            'Make a connection code for a member company. The member pastes it into Settings › Integrations › MTO in their PMS or TMS.',
          )}
        </p>
      </div>
      <Input
        value={search}
        placeholder={t('link.search', 'Search companies')}
        onChange={(event) => setSearch(event.target.value)}
      />
      {links.isPending && <Spinner />}
      {links.isError && (
        <p role="alert" className="text-sm text-destructive">
          {links.error.message}
        </p>
      )}
      {links.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">{t('no-companies', 'No companies yet')}</p>
      )}
      {!!links.data?.length && (
        <ul className="divide-y rounded-md border">
          {links.data.map((row) => (
            <li
              key={row.contactId}
              className="flex flex-wrap items-start justify-between gap-2 px-3"
            >
              <div className="min-w-0 py-3 text-sm">
                <p className="truncate font-medium">{row.name}</p>
                <p className="text-xs text-muted-foreground">
                  {Object.entries(types).find(([id]) => id === row.membershipTypeId)?.[1] ??
                    row.membershipTypeId}
                  {' · '}
                  {statuses[row.status ?? 'none']}
                  {row.source && ` · ${row.source.toUpperCase()} ${row.sourceName ?? ''}`}
                  {row.lastSentAt &&
                    ` · ${t('link.last-sent', 'Last sent')} ${format.dateTime(row.lastSentAt)}`}
                </p>
                <WorkspaceLine row={row} />
              </div>
              {can('company.manage') && (
                <LinkActions contactId={row.contactId} linked={!!row.status} />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
