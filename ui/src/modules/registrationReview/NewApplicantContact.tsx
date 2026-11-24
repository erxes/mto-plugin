import { IconLetterCase, IconMail, IconPhone, IconTag, IconUserPlus } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Input, PanelFormRow } from 'erxes-ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RegistrationTypeSelect } from '@/contacts/ContactPickers.tsx';
import {
  contactProcedures,
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  type Contact,
  type ContactType,
  type RegistrationMembershipTypeId,
} from '@/contacts/useContacts.ts';
import { useMtoCan } from '~/hooks/useMtoCan.ts';

interface NewApplicantContactProps {
  contactType: ContactType;
  membershipTypeId?: RegistrationMembershipTypeId;
  onCreated: (contact: Contact) => void;
}

const emptyFields = { name: '', email: '', phone: '' };

type ContactFields = typeof emptyFields;

const ApplicantContactFields = ({
  fields,
  onChange,
}: {
  fields: ContactFields;
  onChange: (value: ContactFields) => void;
}) => {
  const { t } = useTranslation('mto');
  const id = useId();

  const inputs = [
    { key: 'name', label: t('name', 'Name'), type: 'text', length: 200, icon: IconLetterCase },
    { key: 'email', label: t('email', 'Email'), type: 'email', length: 254, icon: IconMail },
    { key: 'phone', label: t('phone', 'Phone'), type: 'tel', length: 40, icon: IconPhone },
  ] as const;

  return inputs.map(({ key, label, type, length, icon }) => (
    <PanelFormRow
      key={key}
      label={label}
      icon={icon}
      htmlFor={`${id}-${key}`}
      required={key === 'name'}
    >
      <Input
        id={`${id}-${key}`}
        type={type}
        value={fields[key]}
        maxLength={length}
        onChange={(event) => onChange({ ...fields, [key]: event.currentTarget.value })}
        variant="bordered"
      />
    </PanelFormRow>
  ));
};

const ApplicantKind = ({
  contactType,
  value,
  onChange,
}: {
  contactType: ContactType;
  value?: RegistrationMembershipTypeId;
  onChange: (value: RegistrationMembershipTypeId) => void;
}) => {
  const { t } = useTranslation('mto');
  const id = useId();

  return (
    <PanelFormRow label={t('registration-type', 'Registration type')} icon={IconTag} htmlFor={id}>
      <RegistrationTypeSelect
        id={id}
        contactType={contactType}
        value={value}
        onValueChange={onChange}
      />
    </PanelFormRow>
  );
};

export const NewApplicantContact = ({
  contactType,
  membershipTypeId,
  onCreated,
}: NewApplicantContactProps) => {
  const { t } = useTranslation('mto');
  const cache = useQueryClient();
  const can = useMtoCan();
  const [expanded, setExpanded] = useState(false);
  const [fields, setFields] = useState(emptyFields);
  const [selectedType, setSelectedType] = useState<RegistrationMembershipTypeId>();
  const types = REGISTRATION_MEMBERSHIP_TYPE_IDS[contactType];
  const type = membershipTypeId ?? types.find((item) => item === selectedType) ?? types[0];
  const procedures = contactProcedures(contactType);

  const add = useMutation(
    procedures.add.mutationOptions({
      onSuccess: (contact) => {
        void cache.invalidateQueries({ queryKey: procedures.key() });
        onCreated(contact);
      },
    }),
  );

  if (!can(`${contactType}.manage`)) return null;

  if (!expanded)
    return (
      <Button type="button" variant="outline" onClick={() => setExpanded(true)}>
        <IconUserPlus />
        {t('application.new-applicant', 'New applicant')}
      </Button>
    );

  return (
    <div className="space-y-3 rounded-lg border p-3">
      {!membershipTypeId && (
        <ApplicantKind contactType={contactType} value={type} onChange={setSelectedType} />
      )}
      <ApplicantContactFields fields={fields} onChange={setFields} />
      {add.error && (
        <p className="text-sm text-destructive" role="alert">
          {add.error.message}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={add.isPending || !fields.name.trim() || !type}
          onClick={() => {
            if (type && !add.isPending)
              add.mutate({
                membershipTypeId: type,
                name: fields.name.trim(),
                email: fields.email.trim() || undefined,
                phone: fields.phone.trim() || undefined,
              });
          }}
        >
          {add.isPending
            ? t('saving', 'Saving…')
            : t('application.create-applicant', 'Create applicant')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={add.isPending}
          onClick={() => setExpanded(false)}
        >
          {t('cancel', 'Cancel')}
        </Button>
      </div>
    </div>
  );
};
