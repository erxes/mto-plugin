import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Input, Label, Select, Spinner, toast } from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { orpc } from '~/orpc.ts';

const COMPANY_TYPES = [
  'hotel',
  'tourist_camp',
  'tour_operator',
  'travel_agent',
  'local_community',
  'tourism_service_org',
] as const;

type System = 'pms' | 'tms' | 'none';

interface Values {
  partnerApiUrl: string;
  partnerKey: string;
  pmsApiUrl: string;
  tmsApiUrl: string;
  websiteUrl: string;
  systems: Record<string, System>;
}

type Saved = Omit<Values, 'partnerKey'> & { partnerKeySaved: boolean };

const SYSTEMS = ['pms', 'tms', 'none'] as const;

const SystemsField = ({
  systems,
  disabled,
  onChange,
}: {
  systems: Record<string, System>;
  disabled: boolean;
  onChange: (systems: Record<string, System>) => void;
}) => {
  const { t } = useTranslation('mto');
  const types = useRegistrationTypeLabels();

  const labels: Record<System, string> = {
    pms: 'PMS',
    tms: 'TMS',
    none: t('workspace.none', 'No workspace'),
  };

  return (
    <div className="grid gap-2">
      <Label>{t('workspace.systems', 'System by membership type')}</Label>
      {COMPANY_TYPES.map((type) => (
        <div key={type} className="flex items-center justify-between gap-3 text-sm">
          <span>{types[type]}</span>
          <Select
            value={systems[type] ?? 'none'}
            disabled={disabled}
            onValueChange={(value) => onChange({ ...systems, [type]: value })}
          >
            <Select.Trigger variant="bordered" className="w-40">
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              {SYSTEMS.map((system) => (
                <Select.Item key={system} value={system}>
                  {labels[system]}
                </Select.Item>
              ))}
            </Select.Content>
          </Select>
        </div>
      ))}
    </div>
  );
};

const UrlField = ({
  id,
  label,
  value,
  disabled,
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  disabled: boolean;
  placeholder?: string;
  onChange: (value: string) => void;
}) => (
  <div className="grid gap-1">
    <Label htmlFor={id}>{label}</Label>
    <Input
      id={id}
      value={value}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    />
  </div>
);

const AddressFields = ({
  values,
  disabled,
  set,
}: {
  values: Values;
  disabled: boolean;
  set: (key: 'pmsApiUrl' | 'tmsApiUrl' | 'websiteUrl', value: string) => void;
}) => {
  const { t } = useTranslation('mto');

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <UrlField
          id="pms-api-url"
          label={t('workspace.pms-api', 'PMS API')}
          placeholder="https://pms.plugins.erxes.io/api"
          value={values.pmsApiUrl}
          disabled={disabled}
          onChange={(value) => set('pmsApiUrl', value)}
        />
        <UrlField
          id="tms-api-url"
          label={t('workspace.tms-api', 'TMS API')}
          placeholder="https://tms.plugins.erxes.io/api"
          value={values.tmsApiUrl}
          disabled={disabled}
          onChange={(value) => set('tmsApiUrl', value)}
        />
      </div>
      <UrlField
        id="website-url"
        label={t('workspace.website', 'Website, where workspaces open the registration form')}
        placeholder="https://mto.mn"
        value={values.websiteUrl}
        disabled={disabled}
        onChange={(value) => set('websiteUrl', value)}
      />
    </>
  );
};

const WorkspaceForm = ({ saved, editable }: { saved: Saved; editable: boolean }) => {
  const { t } = useTranslation('mto');
  const queryClient = useQueryClient();
  const [values, setValues] = useState<Values>({ ...saved, partnerKey: '' });

  const save = useMutation(
    orpc.settings.saveWorkspace.mutationOptions({
      onSuccess: (answer) => {
        queryClient.setQueryData(orpc.settings.workspace.queryKey({ input: {} }), answer);
        toast({ title: t('settings.actions.saved', 'Settings saved') });
      },
      onError: (error) => toast({ title: error.message, variant: 'destructive' }),
    }),
  );

  const set = <K extends keyof Values>(key: K, value: Values[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const submit = () =>
    save.mutate({
      partnerApiUrl: values.partnerApiUrl.trim(),
      partnerKey: values.partnerKey.trim() || undefined,
      pmsApiUrl: values.pmsApiUrl.trim(),
      tmsApiUrl: values.tmsApiUrl.trim(),
      websiteUrl: values.websiteUrl.trim(),
      systems: values.systems,
    });

  return (
    <div className="grid gap-3">
      <UrlField
        id="partner-api-url"
        label={t('workspace.partner-api', 'Partner API')}
        value={values.partnerApiUrl}
        disabled={!editable}
        onChange={(value) => set('partnerApiUrl', value)}
      />
      <div className="grid gap-1">
        <Label htmlFor="partner-key">
          {t('workspace.partner-key', 'Partner secret key')}
          {saved.partnerKeySaved && ` · ${t('workspace.key-saved', 'saved')}`}
        </Label>
        <Input
          id="partner-key"
          type="password"
          autoComplete="off"
          placeholder="xos_sk_…"
          value={values.partnerKey}
          disabled={!editable}
          onChange={(event) => set('partnerKey', event.target.value)}
        />
      </div>
      <AddressFields values={values} disabled={!editable} set={set} />
      <SystemsField
        systems={values.systems}
        disabled={!editable}
        onChange={(systems) => set('systems', systems)}
      />
      {editable && (
        <Button type="button" className="w-fit" disabled={save.isPending} onClick={submit}>
          {t('settings.actions.save', 'Save')}
        </Button>
      )}
    </div>
  );
};

export const WorkspaceSettings = () => {
  const { t } = useTranslation('mto');
  const can = useMtoCan();
  const saved = useQuery(orpc.settings.workspace.queryOptions({ input: {} }));

  return (
    <section className="space-y-4 rounded-lg border bg-background p-5">
      <div className="space-y-1">
        <h2 className="text-base font-semibold">
          {t('workspace.settings-title', 'erxes.io workspaces')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t(
            'workspace.settings-description',
            'A member company signs in with its erxes.io account on the website, gets a workspace with PMS or TMS, and is connected to MTO without a code.',
          )}
        </p>
      </div>
      {saved.isPending && <Spinner />}
      {saved.isError && (
        <p role="alert" className="text-sm text-destructive">
          {saved.error.message}
        </p>
      )}
      {saved.data && (
        <WorkspaceForm
          key={saved.dataUpdatedAt}
          saved={saved.data}
          editable={can('settings.manage')}
        />
      )}
    </section>
  );
};
