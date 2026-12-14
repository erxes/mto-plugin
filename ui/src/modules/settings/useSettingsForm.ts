import type { Client } from '@mto/api';
import type { InferClientOutputs } from '@orpc/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'erxes-ui';
import { type UseFormResetField, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { orpc } from '~/orpc.ts';

export type Settings = InferClientOutputs<Client>['settings']['get'];

export type SettingsValues = {
  instanceId: string;
  ceoUserIds: string[];
  websitePortalId: string;
  websiteMessengerUrl: string;
  registrationFees: Record<string, number>;
};

const useWebsiteSaves = (resetField: UseFormResetField<SettingsValues>) => {
  const saveWebsitePortal = useMutation(
    orpc.settings.saveWebsitePortal.mutationOptions({
      onSuccess: ({ websitePortalId }) =>
        resetField('websitePortalId', { defaultValue: websitePortalId ?? '' }),
    }),
  );

  const saveWebsiteMessenger = useMutation(
    orpc.settings.saveWebsiteMessenger.mutationOptions({
      onSuccess: ({ websiteMessengerUrl }) =>
        resetField('websiteMessengerUrl', { defaultValue: websiteMessengerUrl }),
    }),
  );

  return (
    values: SettingsValues,
    dirtyFields: Partial<Record<keyof SettingsValues, unknown>>,
  ): Promise<unknown>[] => [
    ...(dirtyFields.websitePortalId && values.websitePortalId
      ? [saveWebsitePortal.mutateAsync({ portalId: values.websitePortalId })]
      : []),
    ...(dirtyFields.websiteMessengerUrl
      ? [
          saveWebsiteMessenger.mutateAsync({
            websiteMessengerUrl: values.websiteMessengerUrl.trim(),
          }),
        ]
      : []),
  ];
};

export const useSettingsForm = (settings: Settings) => {
  const { t } = useTranslation('mto');
  const queryClient = useQueryClient();

  const form = useForm<SettingsValues>({
    defaultValues: {
      instanceId: settings.instanceId,
      ceoUserIds: settings.ceoUserIds,
      websitePortalId: settings.websitePortalId ?? '',
      websiteMessengerUrl: settings.websiteMessengerUrl,
      registrationFees: Object.fromEntries(
        settings.registrationFees.map(({ feeKey, amount }) => [feeKey, amount]),
      ),
    },
  });

  const {
    formState: { dirtyFields },
    resetField,
  } = form;

  const saveInstanceId = useMutation(
    orpc.settings.saveInstanceId.mutationOptions({
      onSuccess: ({ instanceId }) => resetField('instanceId', { defaultValue: instanceId }),
    }),
  );

  const saveCeoUsers = useMutation(
    orpc.settings.saveCeoUsers.mutationOptions({
      onSuccess: ({ ceoUserIds }) => resetField('ceoUserIds', { defaultValue: ceoUserIds }),
    }),
  );

  const websiteSaves = useWebsiteSaves(resetField);

  const saveFees = useMutation(
    orpc.settings.saveRegistrationFees.mutationOptions({
      onSuccess: ({ registrationFees }) => {
        for (const { feeKey, amount } of registrationFees) {
          resetField(`registrationFees.${feeKey}`, { defaultValue: amount });
        }

        void queryClient.invalidateQueries({ queryKey: orpc.registrations.access.key() });
      },
    }),
  );

  const instanceEditable = settings.canEditSettings && !settings.instanceIdReadOnly;

  const submit = form.handleSubmit(async (values) => {
    if (!settings.canEditSettings) return;

    const saves: Promise<unknown>[] = [];

    if (instanceEditable && dirtyFields.instanceId) {
      saves.push(saveInstanceId.mutateAsync({ instanceId: values.instanceId }));
    }

    if (settings.canEditCeoUsers && dirtyFields.ceoUserIds) {
      saves.push(saveCeoUsers.mutateAsync({ ceoUserIds: values.ceoUserIds }));
    }

    saves.push(...websiteSaves(values, dirtyFields));

    const registrationFees = settings.registrationFees.flatMap(({ feeKey }) => {
      const amount = values.registrationFees[feeKey];

      return dirtyFields.registrationFees?.[feeKey] && amount !== undefined
        ? [{ feeKey, amount }]
        : [];
    });

    if (registrationFees.length) saves.push(saveFees.mutateAsync({ registrationFees }));

    const results = await Promise.allSettled(saves);

    if (results.some(({ status }) => status === 'fulfilled')) {
      void queryClient.invalidateQueries({ queryKey: orpc.settings.key() });
    }

    const failures = results.flatMap((result) => {
      if (result.status === 'fulfilled') return [];

      if (result.reason instanceof Error) return [result.reason.message];

      return [t('settings.actions.saveFailed', 'Could not save settings')];
    });

    if (failures.length) form.setError('root.save', { message: failures.join(' ') });
    else if (saves.length) toast({ title: t('settings.actions.saved', 'Settings saved') });
  });

  return { form, instanceEditable, submit };
};
