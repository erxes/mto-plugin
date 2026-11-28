import { IconCategory, IconPhoto, IconTag } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Input,
  oneOf,
  PanelField,
  PanelFormLayout,
  PanelFormRow,
  PanelSection,
  readImage,
  Select,
  Skeleton,
  Spinner,
  toast,
  type TRecordDraftProps,
  type TRecordSlotProps,
} from 'erxes-ui';
import { type SubmitEvent, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LogoField, useLogoUpload } from '~/components/LogoField.tsx';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { orpc } from '~/orpc.ts';
import { type Partner, PARTNER_TYPES, usePartner, usePartnerTypes } from './usePartners.ts';

const PartnerForm = ({
  partner,
  onSaved,
  onCancel,
}: {
  partner?: Partner;
  onSaved: (id: string) => void;
  onCancel: () => void;
}) => {
  const { t } = useTranslation('mto');
  const types = usePartnerTypes();
  const formId = useId();
  const queryClient = useQueryClient();
  const image = useLogoUpload(partner?.logo);
  const [name, setName] = useState(partner?.name ?? '');
  const [type, setType] = useState(partner?.type ?? 'support');

  const saved = (row: Partner) => {
    queryClient.setQueryData(orpc.partners.get.queryKey({ input: { id: row.id } }), row);
    void queryClient.invalidateQueries({ queryKey: orpc.partners.key() });
    toast({ title: t('saved', 'Saved') });
    onSaved(row.id);
  };

  const create = useMutation(orpc.partners.create.mutationOptions({ onSuccess: saved }));
  const update = useMutation(orpc.partners.update.mutationOptions({ onSuccess: saved }));
  const mutation = partner ? update : create;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (image.uploading || mutation.isPending) return;

    const input = { name: name.trim(), type, logo: image.value };

    if (partner) update.mutate({ id: partner.id, ...input });
    else create.mutate(input);
  };

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <PanelFormLayout onCancel={onCancel} saving={mutation.isPending || image.uploading}>
        <PanelFormRow
          label={t('partner-type', 'Type')}
          icon={IconCategory}
          required
          htmlFor={`${formId}-type`}
        >
          <Select
            value={type}
            onValueChange={(value) => setType(oneOf(PARTNER_TYPES, value) ?? 'support')}
          >
            <Select.Trigger id={`${formId}-type`} variant="bordered">
              <Select.Value>{types[type]}</Select.Value>
            </Select.Trigger>
            <Select.Content>
              {PARTNER_TYPES.map((value) => (
                <Select.Item key={value} value={value}>
                  {types[value]}
                </Select.Item>
              ))}
            </Select.Content>
          </Select>
        </PanelFormRow>
        <PanelFormRow label={t('name', 'Name')} icon={IconTag} required htmlFor={`${formId}-name`}>
          <Input
            id={`${formId}-name`}
            name="name"
            required
            maxLength={200}
            pattern=".*\S.*"
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
            variant="bordered"
          />
        </PanelFormRow>
        <LogoField label={t('partner-logo', 'Logo')} icon={IconPhoto} image={image} />
        {mutation.error && (
          <p role="alert" className="text-xs text-destructive">
            {mutation.error.message}
          </p>
        )}
      </PanelFormLayout>
    </form>
  );
};

export const PartnerNew = ({ onCreated, onCancel }: TRecordDraftProps) => {
  const { t } = useTranslation('mto');
  const canManage = useMtoCan()('partner.manage');

  return canManage ? (
    <PartnerForm onSaved={onCreated} onCancel={onCancel} />
  ) : (
    <p role="alert" className="p-3 text-xs text-destructive">
      {t('manage-permission-required', 'You do not have permission to make this change.')}
    </p>
  );
};

export const PartnerTitle = ({ contentId }: TRecordSlotProps) => {
  const partner = usePartner(contentId);

  if (partner.isPending) return <Skeleton className="h-4 w-32" />;

  return <span className="truncate">{partner.data?.name ?? partner.error?.message}</span>;
};

export const PartnerDetail = ({ contentId }: TRecordSlotProps) => {
  const { t } = useTranslation('mto');
  const partner = usePartner(contentId);
  const types = usePartnerTypes();
  const canManage = useMtoCan()('partner.manage');
  const [revision, setRevision] = useState(0);
  const reset = () => setRevision((value) => value + 1);

  if (partner.isPending) return <Spinner area="lg" />;

  if (partner.isError)
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {partner.error.message}
      </p>
    );

  if (!canManage) {
    return (
      <PanelSection title={t('partner', 'Partner')}>
        <PanelField label={t('partner-type', 'Type')} icon={IconCategory}>
          {types[partner.data.type]}
        </PanelField>
        <PanelField label={t('name', 'Name')} icon={IconTag}>
          {partner.data.name}
        </PanelField>
        <PanelField label={t('partner-logo', 'Logo')} icon={IconPhoto}>
          {partner.data.logo && (
            <img src={readImage(partner.data.logo)} alt="" className="size-10 object-contain" />
          )}
        </PanelField>
      </PanelSection>
    );
  }

  return (
    <PanelSection title={t('partner', 'Partner')}>
      <PartnerForm
        key={`${contentId}:${revision}`}
        partner={partner.data}
        onCancel={reset}
        onSaved={reset}
      />
    </PanelSection>
  );
};
