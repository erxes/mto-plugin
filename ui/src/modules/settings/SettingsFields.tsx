import { orpc as core, memberQueries } from '@erxes/core-contract/client';
import { useQuery } from '@tanstack/react-query';
import { Badge, Form, Input, MemberInline, Select, SelectMember } from 'erxes-ui';
import type { Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import type { Settings, SettingsValues } from './useSettingsForm.ts';

export const InstanceField = ({
  control,
  disabled,
}: {
  control: Control<SettingsValues>;
  disabled: boolean;
}) => {
  const { t } = useTranslation('mto');

  return (
    <Form.Field
      control={control}
      name="instanceId"
      render={({ field }) => (
        <Form.Item>
          <Form.Control>
            <Input
              {...field}
              aria-label={t('settings.instanceId.title', 'Instance ID')}
              placeholder={t('settings.instanceId.placeholder', 'Enter Instance ID')}
              maxLength={200}
              readOnly={disabled}
              variant="bordered"
            />
          </Form.Control>
        </Form.Item>
      )}
    />
  );
};

export const WebsiteMessengerField = ({
  control,
  disabled,
}: {
  control: Control<SettingsValues>;
  disabled: boolean;
}) => {
  const { t } = useTranslation('mto');

  return (
    <Form.Field
      control={control}
      name="websiteMessengerUrl"
      render={({ field }) => (
        <Form.Item>
          <Form.Label>{t('settings.website.messenger', 'Messenger')}</Form.Label>
          <Form.Control>
            <Input
              {...field}
              type="url"
              inputMode="url"
              placeholder="https://…/widget/messenger.js?key=…"
              maxLength={2000}
              readOnly={disabled}
              variant="bordered"
            />
          </Form.Control>
          <Form.Description>
            {t(
              'settings.website.messengerDescription',
              'The website shows this Frontline messenger in its bottom right corner. Paste the script address from the messenger’s install code. Leave it empty to hide the messenger.',
            )}
          </Form.Description>
          <Form.Message />
        </Form.Item>
      )}
    />
  );
};

export const CeoField = ({
  control,
  disabled,
}: {
  control: Control<SettingsValues>;
  disabled: boolean;
}) => {
  const { t } = useTranslation('mto');

  return (
    <Form.Field
      control={control}
      name="ceoUserIds"
      render={({ field }) => (
        <Form.Item>
          {!disabled && (
            <Form.Control>
              <SelectMember.Field
                aria-label={t('settings.ceo.placeholder', 'Select staff')}
                members={memberQueries}
                type="button"
                value={null}
                placeholder={t('settings.ceo.placeholder', 'Select staff')}
                onValueChange={(id) => {
                  if (id && !field.value.includes(id)) field.onChange([...field.value, id]);
                }}
              />
            </Form.Control>
          )}
          {field.value.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {field.value.map((id) => (
                <Badge
                  key={id}
                  variant="secondary"
                  size="lg"
                  onClose={
                    disabled
                      ? undefined
                      : () => field.onChange(field.value.filter((value) => value !== id))
                  }
                >
                  <MemberInline memberId={id} members={memberQueries} size="xs" />
                </Badge>
              ))}
            </div>
          )}
          {disabled && !field.value.length && (
            <p className="text-sm text-muted-foreground">
              {t('settings.ceo.empty', 'No executive directors selected')}
            </p>
          )}
        </Form.Item>
      )}
    />
  );
};

export const WebsitePortalField = ({
  control,
  disabled,
}: {
  control: Control<SettingsValues>;
  disabled: boolean;
}) => {
  const { t } = useTranslation('mto');
  const portals = useQuery(core.portals.list.queryOptions());

  return (
    <>
      <Form.Field
        control={control}
        name="websitePortalId"
        render={({ field }) => (
          <Form.Item>
            <Form.Label>{t('settings.website.portal', 'Portal')}</Form.Label>
            <Select value={field.value} disabled={disabled} onValueChange={field.onChange}>
              <Form.Control>
                <Select.Trigger variant="bordered">
                  <Select.Value
                    placeholder={t('settings.website.placeholder', 'Choose a portal')}
                  />
                </Select.Trigger>
              </Form.Control>
              <Select.Content>
                {portals.data?.data.map(({ id, name }) => (
                  <Select.Item key={id} value={id}>
                    {name}
                  </Select.Item>
                ))}
              </Select.Content>
            </Select>
            {portals.isError && <p className="text-sm text-destructive">{portals.error.message}</p>}
            <Form.Message />
          </Form.Item>
        )}
      />
      <div className="flex flex-wrap gap-4">
        <Link to="/settings/portals" className="w-fit text-sm font-medium underline">
          {t('settings.website.portals', 'Open portal settings')}
        </Link>
        <Link to="/settings/api-keys?tab=portal" className="w-fit text-sm font-medium underline">
          {t('settings.website.keys', 'Open portal keys')}
        </Link>
      </div>
    </>
  );
};

export const FeeFields = ({
  control,
  fees,
  disabled,
}: {
  control: Control<SettingsValues>;
  fees: Settings['registrationFees'];
  disabled: boolean;
}) => {
  const { t } = useTranslation('mto');
  const names = useRegistrationTypeLabels();

  const groups = [
    { key: 'company', title: t('settings.fees.groups.organization', 'Organizations') },
    { key: 'customer', title: t('settings.fees.groups.individual', 'Individuals') },
  ];

  return groups.map(({ key, title }) => (
    <div key={key} className="space-y-3">
      <h3 className="text-sm font-medium">{title}</h3>
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
        {fees
          .filter(({ group }) => group === key)
          .map(({ feeKey, membershipTypeId, oneTime }) => {
            const name = names[membershipTypeId];

            const label = oneTime
              ? t('settings.fees.licenseExam', '{{name}} (license exam)', { name })
              : membershipTypeId === 'tour_guide'
                ? t('settings.fees.memberGuide', '{{name}} (member guide)', { name })
                : name;

            return (
              <Form.Field
                key={feeKey}
                control={control}
                name={`registrationFees.${feeKey}`}
                rules={{
                  validate: (value) =>
                    (Number.isSafeInteger(value) && value > 0) ||
                    t('settings.fees.validation.amount', 'Enter a whole amount greater than zero'),
                }}
                render={({ field }) => (
                  <Form.Item>
                    <Form.Label>{label} (₮)</Form.Label>
                    <Form.Control>
                      <Input
                        {...field}
                        type="number"
                        step={1}
                        min={1}
                        readOnly={disabled}
                        value={Number.isNaN(field.value) ? '' : field.value}
                        onChange={(event) => field.onChange(event.currentTarget.valueAsNumber)}
                        variant="bordered"
                      />
                    </Form.Control>
                    <Form.Message />
                  </Form.Item>
                )}
              />
            );
          })}
      </div>
    </div>
  ));
};
