import { IconBuilding, IconChevronDown, IconUser } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Button, Combobox, EntityPicker, Label, PanelFormRow, Popover, Select } from 'erxes-ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  contactProcedures,
  type Contact,
  type ContactType,
  type RegistrationMembershipTypeId,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import { orpc } from '~/orpc.ts';

const ApplicantKind = ({
  id,
  value,
  onChange,
}: {
  id: string;
  value: ContactType;
  onChange: (value: ContactType) => void;
}) => {
  const { t } = useTranslation('mto');

  return (
    <PanelFormRow
      label={t('application.applicant-type', 'Applicant type')}
      htmlFor={id}
      icon={IconBuilding}
    >
      <Select value={value} onValueChange={onChange}>
        <Select.Trigger id={id} variant="bordered">
          <Select.Value />
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="company">{t('company', 'Company')}</Select.Item>
          <Select.Item value="customer">{t('customer', 'Customer')}</Select.Item>
        </Select.Content>
      </Select>
    </PanelFormRow>
  );
};

const ApplicantOption = ({ contact, label }: { contact: Contact; label: string }) => (
  <span className="min-w-0 truncate">
    {contact.name}
    <small className="block truncate text-muted-foreground">
      {[label, contact.email || contact.phone].filter(Boolean).join(' · ')}
    </small>
  </span>
);

export const ApplicantPicker = ({
  contactType,
  fixedContactType,
  membershipTypeId,
  selected,
  onContactType,
  onApplicant,
  onRegistration,
}: {
  contactType: ContactType;
  fixedContactType?: boolean;
  membershipTypeId?: RegistrationMembershipTypeId;
  selected: Contact | null;
  onContactType: (type: ContactType) => void;
  onApplicant: (contact: Contact) => void;
  onRegistration: (id: string) => void;
}) => {
  const { t } = useTranslation('mto');
  const labels = useRegistrationTypeLabels();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const query = useQuery(
    contactProcedures(contactType).list.queryOptions({
      input: { search, limit: 40, membershipTypeId },
      enabled: open,
    }),
  );

  const contactLabel = t('application.applicant', 'Applicant');

  return (
    <>
      {!fixedContactType && (
        <ApplicantKind id={`${id}-type`} value={contactType} onChange={onContactType} />
      )}
      <PanelFormRow label={contactLabel} htmlFor={`${id}-applicant`} icon={IconUser} required>
        <Popover open={open} onOpenChange={setOpen}>
          <Popover.Trigger
            render={
              <Button
                id={`${id}-applicant`}
                type="button"
                variant="outline"
                className="w-full justify-between"
              >
                <span className="truncate">
                  {selected?.name || t('application.choose-applicant', 'Choose an applicant')}
                </span>
                <IconChevronDown />
              </Button>
            }
          />
          <Combobox.Content>
            <EntityPicker
              items={query.data?.items ?? []}
              itemKey={(item) => ({ id: item.contactId, label: item.name })}
              renderItem={(item) => (
                <ApplicantOption contact={item} label={labels[item.membershipTypeId]} />
              )}
              value={selected ? [selected.contactId] : []}
              onValueChange={([contactId]) => {
                const contact = query.data?.items.find((item) => item.contactId === contactId);

                if (!contact) return;

                setOpen(false);

                if (contact.applicationId) onRegistration(contact.applicationId);
                else onApplicant(contact);
              }}
              onSearchChange={setSearch}
              loading={query.isFetching}
              error={query.error}
            />
          </Combobox.Content>
        </Popover>
      </PanelFormRow>
    </>
  );
};

export const ApplicationBranchPicker = ({
  membershipTypeId,
  initial,
  value,
  onChange,
}: {
  membershipTypeId: RegistrationMembershipTypeId;
  initial: string[];
  value: string[];
  onChange?: (value: string[]) => void;
}) => {
  const { t } = useTranslation('mto');
  const id = useId();
  const [open, setOpen] = useState(false);

  const options = useQuery(
    orpc.registrations.branchOptions.queryOptions({
      input: { membershipTypeId, branchIds: initial },
    }),
  );

  const branches = options.data ?? [];

  const names = value.map(
    (branchId) => branches.find(({ id: optionId }) => optionId === branchId)?.name ?? branchId,
  );

  const label = t('branches', 'Branches');

  if (!onChange)
    return (
      <dl className="space-y-1.5">
        <dt className="text-sm font-medium">{label}</dt>
        <dd className="text-sm text-muted-foreground">{names.join(', ') || '—'}</dd>
      </dl>
    );

  return (
    <div className="space-y-2">
      <Label htmlFor={id} variant="plain">
        {label}
      </Label>
      <Popover open={open} onOpenChange={setOpen}>
        <Popover.Trigger
          render={
            <Button
              id={id}
              type="button"
              variant="outline"
              aria-describedby={`${id}-hint`}
              className="w-full justify-between"
            >
              <span className="truncate">
                {names.join(', ') || t('application.choose-branches', 'Choose branches')}
              </span>
              <IconChevronDown />
            </Button>
          }
        />
        <Combobox.Content>
          <EntityPicker
            items={branches}
            itemKey={(item) => ({ id: item.id, label: item.name })}
            value={value}
            onValueChange={(next) => {
              if (next.length <= 3) onChange(next);
            }}
            multiple
            loading={options.isPending}
            error={options.error}
          />
        </Combobox.Content>
      </Popover>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {t(
          'application.branch-limit',
          'Choose up to three branches. The first is the primary branch.',
        )}
      </p>
    </div>
  );
};
