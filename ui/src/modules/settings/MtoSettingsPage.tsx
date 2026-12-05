import { orpc as core } from '@erxes/core-contract/client';
import { useQuery } from '@tanstack/react-query';
import { Button, PageContainer, ScrollArea, Spinner } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ContentPageHeader } from '~/components/ContentPageHeader.tsx';
import { ContactLinksSettings } from '@/contacts/ContactLinksSettings.tsx';
import { orpc } from '~/orpc.ts';
import { SettingsForm } from './SettingsForm.tsx';
import { WorkspaceSettings } from './WorkspaceSettings.tsx';

export const MtoSettingsPage = () => {
  const { t } = useTranslation('mto');
  const settings = useQuery(orpc.settings.get.queryOptions({ input: {} }));
  const identity = useQuery(core.auth.me.queryOptions({ staleTime: 60_000, retry: false }));
  const canManagePayments = identity.data?.permissions.includes('payments.manage');

  return (
    <PageContainer>
      <ContentPageHeader
        items={[{ label: t('settings.title', 'Settings'), to: '/mto/settings' }]}
      />
      <ScrollArea fitWidth className="min-h-0 flex-1">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-6">
          {settings.isPending && <Spinner area="lg" />}
          {settings.isError && (
            <div className="space-y-3" role="alert">
              <p className="text-sm text-destructive">{settings.error.message}</p>
              <Button type="button" variant="outline" onClick={() => void settings.refetch()}>
                {t('settings.actions.retry', 'Try again')}
              </Button>
            </div>
          )}
          {settings.data && <SettingsForm settings={settings.data} />}
          {settings.data && <ContactLinksSettings />}
          {settings.data && <WorkspaceSettings />}
          {settings.data && canManagePayments && (
            <section className="grid gap-2 rounded-lg border p-4">
              <h2 className="font-semibold">{t('settings.payments.title', 'Payments')}</h2>
              <p className="text-sm text-muted-foreground">
                {t(
                  'settings.payments.description',
                  'Choose the gateways MTO can use in Core payment settings.',
                )}
              </p>
              <Link to="/settings/payments" className="w-fit text-sm font-medium underline">
                {t('settings.payments.open', 'Open payment settings')}
              </Link>
            </section>
          )}
        </div>
      </ScrollArea>
    </PageContainer>
  );
};
