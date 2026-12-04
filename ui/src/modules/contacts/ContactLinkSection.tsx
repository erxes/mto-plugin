import { IconCalendarStats, IconKey, IconPlugConnected, IconUnlink } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  CopyText,
  PanelField,
  PanelSection,
  Spinner,
  useConfirm,
  useFormat,
} from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { orpc } from '~/orpc.ts';

export const useLinkStatusLabels = () => {
  const { t } = useTranslation('mto');

  return {
    none: t('link.none', 'Not connected'),
    issued: t('link.issued', 'Code made, waiting for the system'),
    connected: t('link.connected', 'Connected'),
    disconnected: t('link.disconnected', 'Disconnected by the member'),
  };
};

export const LinkActions = ({ contactId, linked }: { contactId: string; linked: boolean }) => {
  const { t } = useTranslation('mto');
  const { confirm } = useConfirm();
  const queryClient = useQueryClient();
  const [code, setCode] = useState<string | null>(null);

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: orpc.companies.link.queryKey({ input: { contactId } }),
      }),
      queryClient.invalidateQueries({ queryKey: orpc.companies.links.key() }),
    ]);

  const issue = useMutation(
    orpc.companies.issueCode.mutationOptions({
      onSuccess: (answer) => {
        setCode(answer.code);

        return refresh();
      },
    }),
  );

  const remove = useMutation(orpc.companies.removeLink.mutationOptions({ onSuccess: refresh }));

  const issueCode = () => {
    if (!linked) return issue.mutate({ contactId });

    void confirm({
      message: t('link.reissue-confirm', 'Make a new code? The current one stops working.'),
    }).then(() => issue.mutate({ contactId }));
  };

  const disconnect = () =>
    void confirm({
      message: t(
        'link.remove-confirm',
        'Disconnect the system and delete the counts it sent? Its code stops working.',
      ),
      options: { variants: { ok: 'destructive' } },
    }).then(() => remove.mutate({ contactId }));

  return (
    <div className="flex flex-col gap-2 p-3">
      {code && (
        <div className="flex flex-col gap-1 rounded-md border p-2">
          <p className="text-xs text-muted-foreground">
            {t(
              'link.code-hint',
              'Shown once. The member pastes it into Settings › Integrations › MTO in their PMS or TMS.',
            )}
          </p>
          <CopyText value={code}>
            <code className="block break-all text-xs">{code}</code>
          </CopyText>
        </div>
      )}
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={issue.isPending} onClick={issueCode}>
          <IconKey />
          {linked ? t('link.reissue', 'New code') : t('link.issue', 'Make code')}
        </Button>
        {linked && (
          <Button variant="secondary" size="sm" disabled={remove.isPending} onClick={disconnect}>
            <IconUnlink />
            {t('link.remove', 'Disconnect')}
          </Button>
        )}
      </div>
      {(issue.error ?? remove.error) && (
        <p role="alert" className="text-xs text-destructive">
          {(issue.error ?? remove.error)?.message}
        </p>
      )}
    </div>
  );
};

export const ContactLinkSection = ({ contactId }: { contactId: string }) => {
  const { t } = useTranslation('mto');
  const format = useFormat();
  const statuses = useLinkStatusLabels();
  const can = useMtoCan();
  const link = useQuery(orpc.companies.link.queryOptions({ input: { contactId } }));
  const data = link.data;

  return (
    <PanelSection title={t('link.title', 'PMS / TMS')}>
      {link.isPending && <Spinner />}
      {link.error && (
        <p role="alert" className="p-3 text-xs text-destructive">
          {link.error.message}
        </p>
      )}
      {!link.isPending && !link.error && (
        <>
          <PanelField label={t('link.status', 'Status')} icon={IconPlugConnected}>
            <span className="truncate px-2">
              {statuses[data?.status ?? 'none']}
              {data?.source && ` · ${data.source.toUpperCase()} ${data.sourceName}`}
            </span>
          </PanelField>
          {data?.lastSentAt && (
            <PanelField label={t('link.last-sent', 'Last sent')} icon={IconCalendarStats}>
              <span className="px-2">{format.dateTime(data.lastSentAt)}</span>
            </PanelField>
          )}
          {data?.months.map(({ month, count }) => (
            <PanelField key={month} label={month} icon={IconCalendarStats}>
              <span className="px-2">{t('link.tourists', '{{count}} tourists', { count })}</span>
            </PanelField>
          ))}
          {can('company.manage') && <LinkActions contactId={contactId} linked={!!data} />}
        </>
      )}
    </PanelSection>
  );
};
