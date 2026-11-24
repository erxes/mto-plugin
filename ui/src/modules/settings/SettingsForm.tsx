import { Button, Form } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CeoField, FeeFields, InstanceField } from './SettingsFields.tsx';
import { type Settings, useSettingsForm } from './useSettingsForm.ts';

const SettingsCard = ({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) => (
  <section className="space-y-4 rounded-lg border bg-background p-5">
    <div className="space-y-1">
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
    {children}
  </section>
);

export const SettingsForm = ({ settings }: { settings: Settings }) => {
  const { t } = useTranslation('mto');
  const { form, instanceEditable, submit } = useSettingsForm(settings);

  const {
    control,
    formState: { isDirty, isSubmitting, errors },
  } = form;

  return (
    <Form {...form}>
      <form className="space-y-4" noValidate onSubmit={(event) => void submit(event)}>
        <SettingsCard
          title={t('settings.instanceId.title', 'Instance ID')}
          description={
            settings.instanceIdReadOnly
              ? t(
                  'settings.instanceId.saasNotice',
                  'In SaaS, the Instance ID is your organization ID.',
                )
              : t('settings.instanceId.description', 'Identifies this MTO installation.')
          }
        >
          <InstanceField control={control} disabled={!instanceEditable || isSubmitting} />
        </SettingsCard>
        <SettingsCard
          title={t('settings.ceo.title', 'Executive director')}
          description={t(
            'settings.ceo.description',
            'Staff who give final approval to registrations approved by an admin.',
          )}
        >
          {!settings.canEditCeoUsers && (
            <p className="text-sm text-muted-foreground">
              {t('settings.ceo.ownerOnly', 'Only the organization owner can change this.')}
            </p>
          )}
          <CeoField control={control} disabled={!settings.canEditCeoUsers || isSubmitting} />
        </SettingsCard>
        <SettingsCard
          title={t('settings.fees.title', 'Registration fees')}
          description={t(
            'settings.fees.description',
            'Set the annual fee for each membership type. Eligible organizations pay 100%, 75%, 50%, or 25% when joining, depending on the quarter. Renewals use the full amount.',
          )}
        >
          <FeeFields
            control={control}
            fees={settings.registrationFees}
            disabled={!settings.canEditSettings || isSubmitting}
          />
        </SettingsCard>
        {settings.canEditSettings && (
          <div className="sticky bottom-0 flex items-center justify-end gap-2 border-t bg-background/95 py-3 backdrop-blur">
            {errors.root?.save?.message && (
              <p role="alert" className="mr-auto text-sm text-destructive">
                {errors.root.save.message}
              </p>
            )}
            <Button
              type="button"
              variant="ghost"
              disabled={!isDirty || isSubmitting}
              onClick={() => form.reset()}
            >
              {t('settings.actions.discard', 'Discard')}
            </Button>
            <Button type="submit" disabled={!isDirty || isSubmitting}>
              {isSubmitting
                ? t('settings.actions.saving', 'Saving…')
                : t('settings.actions.save', 'Save')}
            </Button>
          </div>
        )}
      </form>
    </Form>
  );
};
