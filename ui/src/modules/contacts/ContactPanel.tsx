import { contactQueries, memberQueries } from '@erxes/core-contract/client';
import {
  IconCalendarPlus,
  IconId,
  IconLetterCase,
  IconMail,
  IconPhone,
  IconSitemap,
  IconTag,
  IconUserPlus,
} from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ContactLink,
  Input,
  MemberInline,
  PanelField,
  PanelFormLayout,
  PanelFormRow,
  PanelSection,
  Skeleton,
  Spinner,
  textOf,
  type TRecordDraftProps,
  type TRecordSlotProps,
  useFormat,
} from 'erxes-ui';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { invalidateRegistrationQueries } from '@/registrationReview/cache.ts';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { ContactLinkSection } from './ContactLinkSection.tsx';
import { BranchSelect, NO_BRANCH, RegistrationTypeSelect } from './ContactPickers.tsx';
import {
  type Contact,
  type ContactType,
  contactProcedures,
  contactTypeOf,
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  useContact,
  useContactText,
  useRegistrationTypeLabels,
} from './useContacts.ts';

const ContactCreatedBy = ({ createdBy }: { createdBy: string }) => {
  const { t } = useTranslation('mto');

  if (createdBy === 'website') return <span className="px-2">{t('website', 'Website')}</span>;

  return <MemberInline memberId={createdBy} members={memberQueries} />;
};

const ContactNewFields = ({
  contactType,
  membershipTypeId,
  showBranch,
}: {
  contactType: ContactType;
  membershipTypeId: unknown;
  showBranch: boolean;
}) => {
  const { t } = useTranslation('mto');
  const id = useId();
  const ids = REGISTRATION_MEMBERSHIP_TYPE_IDS[contactType];

  return (
    <>
      <PanelFormRow label={t('name', 'Name')} icon={IconLetterCase} htmlFor={`${id}-name`} required>
        <Input
          id={`${id}-name`}
          name="name"
          required
          maxLength={200}
          pattern=".*\S.*"
          variant="bordered"
          text="sm"
        />
      </PanelFormRow>
      <PanelFormRow label={t('email', 'Email')} icon={IconMail} htmlFor={`${id}-email`}>
        <Input id={`${id}-email`} name="email" type="email" variant="bordered" text="sm" />
      </PanelFormRow>
      <PanelFormRow label={t('phone', 'Phone')} icon={IconPhone} htmlFor={`${id}-phone`}>
        <Input id={`${id}-phone`} name="phone" type="tel" variant="bordered" text="sm" />
      </PanelFormRow>
      <PanelFormRow
        label={t('registration-type', 'Registration type')}
        icon={IconTag}
        htmlFor={`${id}-membershipTypeId`}
        required
      >
        <RegistrationTypeSelect
          id={`${id}-membershipTypeId`}
          contactType={contactType}
          name="membershipTypeId"
          defaultValue={ids.find((value) => value === membershipTypeId) ?? ids[0]}
        />
      </PanelFormRow>
      {showBranch && (
        <PanelFormRow label={t('branch', 'Branch')} icon={IconSitemap} htmlFor={`${id}-branchId`}>
          <BranchSelect id={`${id}-branchId`} name="branchId" />
        </PanelFormRow>
      )}
    </>
  );
};

const ContactNew = ({
  contactType,
  defaults,
  onCreated,
  onCancel,
}: TRecordDraftProps & { contactType: ContactType }) => {
  const { t } = useTranslation('mto');
  const words = useContactText(contactType);
  const queryClient = useQueryClient();
  const can = useMtoCan();
  const ids = REGISTRATION_MEMBERSHIP_TYPE_IDS[contactType];
  const procedures = contactProcedures(contactType);

  const add = useMutation(
    procedures.add.mutationOptions({
      onSuccess: (contact) => {
        queryClient.setQueryData(
          procedures.get.queryKey({ input: { contactId: contact.contactId } }),
          contact,
        );
        void queryClient.invalidateQueries({ queryKey: procedures.key() });
        onCreated(contact.contactId);
      },
    }),
  );

  const save = (form: FormData) => {
    const branchId = textOf(form.get('branchId')).trim();
    const membershipTypeId = ids.find((id) => id === form.get('membershipTypeId'));

    if (add.isPending || !membershipTypeId) return;

    add.mutate({
      name: textOf(form.get('name')).trim(),
      membershipTypeId,
      email: textOf(form.get('email')).trim() || undefined,
      phone: textOf(form.get('phone')).trim() || undefined,
      branchId: branchId === NO_BRANCH ? null : branchId || null,
    });
  };

  if (!can(`${contactType}.manage`)) {
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {t('manage-permission-required', 'You do not have permission to make this change.')}
      </p>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save(new FormData(event.currentTarget));
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <PanelFormLayout onCancel={onCancel} saving={add.isPending} saveLabel={words.add}>
        <p className="pb-2 text-xs text-muted-foreground">{words.note}</p>
        <ContactNewFields
          contactType={contactType}
          membershipTypeId={defaults.membershipTypeId}
          showBranch={can('branch.view')}
        />
        {add.error && (
          <p role="alert" className="text-xs text-destructive">
            {add.error.message}
          </p>
        )}
      </PanelFormLayout>
    </form>
  );
};

export const CompanyNew = (props: TRecordDraftProps) => (
  <ContactNew contactType="company" {...props} />
);

export const CustomerNew = (props: TRecordDraftProps) => (
  <ContactNew contactType="customer" {...props} />
);

export const ContactTitle = ({ contentType, contentId }: TRecordSlotProps) => {
  const contact = useContact(contactTypeOf(contentType), contentId);

  if (contact.isPending) return <Skeleton className="h-4 w-32" />;

  return <span className="truncate">{contact.data?.name ?? contact.error?.message}</span>;
};

const ContactFields = ({ contact }: { contact: Contact }) => {
  const { t } = useTranslation('mto');
  const words = useContactText(contact.contactType);
  const format = useFormat();
  const labels = useRegistrationTypeLabels();
  const queryClient = useQueryClient();
  const can = useMtoCan();
  const canManage = can(`${contact.contactType}.manage`);
  const canChangeBranch = canManage && can('branch.view');
  const procedures = contactProcedures(contact.contactType);

  const update = useMutation(
    procedures.update.mutationOptions({
      onSuccess: (saved) => {
        queryClient.setQueryData(
          procedures.get.queryKey({ input: { contactId: saved.contactId } }),
          saved,
        );

        return invalidateRegistrationQueries(queryClient);
      },
    }),
  );

  return (
    <PanelSection title={words.one}>
      <PanelField label={t('in-erxes', 'In erxes')} icon={IconId} cell={false}>
        <ContactLink
          contentType={contact.contactType === 'company' ? 'core:company' : 'core:customer'}
          contentId={contact.contactId}
          contacts={contactQueries}
        />
      </PanelField>
      <PanelField label={t('email', 'Email')} icon={IconMail}>
        <span className="truncate px-2">{contact.email}</span>
      </PanelField>
      <PanelField label={t('phone', 'Phone')} icon={IconPhone}>
        <span className="truncate px-2">{contact.phone}</span>
      </PanelField>
      <PanelField
        label={t('registration-type', 'Registration type')}
        icon={IconTag}
        cell={!canManage}
      >
        {canManage ? (
          <RegistrationTypeSelect
            contactType={contact.contactType}
            value={contact.membershipTypeId}
            disabled={update.isPending}
            onValueChange={(membershipTypeId) =>
              update.mutate({ contactId: contact.contactId, membershipTypeId })
            }
          />
        ) : (
          labels[contact.membershipTypeId]
        )}
      </PanelField>
      <PanelField label={t('branch', 'Branch')} icon={IconSitemap} cell={!canChangeBranch}>
        {canChangeBranch ? (
          <BranchSelect
            value={contact.branchId}
            label={contact.branchName}
            disabled={update.isPending}
            onValueChange={(branchId) => update.mutate({ contactId: contact.contactId, branchId })}
          />
        ) : (
          contact.branchName
        )}
      </PanelField>
      <PanelField label={t('added-by', 'Added by')} icon={IconUserPlus}>
        <ContactCreatedBy createdBy={contact.createdBy} />
      </PanelField>
      <PanelField label={t('added', 'Added')} icon={IconCalendarPlus}>
        <span className="px-2">{format.dateTime(contact.createdAt)}</span>
      </PanelField>
      {update.error && (
        <p role="alert" className="p-3 text-xs text-destructive">
          {update.error.message}
        </p>
      )}
    </PanelSection>
  );
};

export const ContactDetail = ({ contentType, contentId }: TRecordSlotProps) => {
  const contact = useContact(contactTypeOf(contentType), contentId);

  if (contact.isPending) return <Spinner area="lg" />;

  if (contact.isError) {
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {contact.error.message}
      </p>
    );
  }

  return (
    <>
      <ContactFields contact={contact.data} />
      {contact.data.contactType === 'company' && (
        <ContactLinkSection contactId={contact.data.contactId} />
      )}
    </>
  );
};
