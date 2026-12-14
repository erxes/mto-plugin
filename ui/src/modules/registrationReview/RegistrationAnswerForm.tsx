import { IconUser } from '@tabler/icons-react';
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PanelField, Spinner, toast, type TRecordDraftProps } from 'erxes-ui';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import {
  type Contact,
  type ContactType,
  type RegistrationMembershipTypeId,
  REGISTRATION_MEMBERSHIP_TYPE_IDS,
  contactProcedures,
} from '@/contacts/useContacts.ts';
import { orpc } from '~/orpc.ts';
import { ApplicantPicker } from './ApplicationPickers.tsx';
import { invalidateRegistrationQueries } from './cache.ts';
import { NewApplicantContact } from './NewApplicantContact.tsx';
import { formForMembership, type Answers } from '@mto/api/forms/model.ts';
import { ApplicationForm, ApplicationFooter } from './forms/ApplicationForm.tsx';
import type { Application } from './types.ts';

const emptyAnswers: Answers = {};
const emptyBranches: string[] = [];
const { company, customer } = REGISTRATION_MEMBERSHIP_TYPE_IDS;
const membershipTypes = [...company, ...customer];

const initialAnswers = (contact: Contact): Answers => {
  const availableFields = formForMembership(contact.membershipTypeId)?.sections.flatMap(
    ({ repeat, fields }) => (repeat ? [] : fields),
  );

  const profile =
    contact.contactType === 'company'
      ? { profileIsActive: true, profilePhone: contact.phone, profileEmail: contact.email }
      : {};

  const available = {
    ...profile,
    companyName: contact.contactType === 'company' ? contact.name : undefined,
    profileBusinessNameMn: contact.contactType === 'company' ? contact.name : undefined,
    email: contact.email,
    phone: contact.phone,
    phoneNumber: contact.phone,
    contactPhone: contact.phone,
  };

  return Object.fromEntries(
    Object.entries(available).filter(
      ([key, value]) => value && availableFields?.some((field) => field.key === key),
    ),
  );
};

const draftOf = (applicant: Contact) => ({
  applicant,
  answers: initialAnswers(applicant),
  branchIds: applicant.branchId ? [applicant.branchId] : emptyBranches,
});

export const RegistrationNew = ({ defaults, onCreated, onCancel }: TRecordDraftProps) => {
  const { t } = useTranslation('mto');
  const [search] = useSearchParams();
  const access = useQuery(orpc.registrations.access.queryOptions({ input: {} }));

  const preferred =
    membershipTypes.find((type) => type === defaults.membershipTypeId) ??
    membershipTypes.find((type) => type === search.get('membershipTypeId'));

  const fixedType =
    defaults.contactType === 'company' || defaults.contactType === 'customer'
      ? defaults.contactType
      : undefined;

  const applicantId =
    fixedType && typeof defaults.applicantId === 'string' && defaults.applicantId
      ? defaults.applicantId
      : undefined;

  const contactQuery = useQuery(
    contactProcedures(fixedType ?? 'company').get.queryOptions({
      input: access.data?.canManage && applicantId ? { contactId: applicantId } : skipToken,
    }),
  );

  if (access.isPending) return <Spinner />;

  if (!access.data?.canManage)
    return (
      <p role="alert" className="p-3">
        {access.error?.message ??
          t('manage-permission-required', 'You do not have permission to make this change.')}
      </p>
    );

  if (applicantId && contactQuery.isPending) return <Spinner />;

  if (
    applicantId &&
    (!contactQuery.data || (preferred && contactQuery.data.membershipTypeId !== preferred))
  )
    return (
      <p role="alert" className="p-3">
        {contactQuery.error?.message ??
          t(
            'application.applicant-type-mismatch',
            'This applicant belongs to a different registration type.',
          )}
      </p>
    );

  return (
    <RegistrationDraft
      preferred={preferred}
      fixedType={fixedType}
      initialApplicant={applicantId ? contactQuery.data : undefined}
      onCreated={onCreated}
      onCancel={onCancel}
    />
  );
};

const useCreateApplication = (onCreated: (id: string) => void) => {
  const cache = useQueryClient();

  return useMutation(
    orpc.registrations.create.mutationOptions({
      onSuccess: ({ id }) => {
        void invalidateRegistrationQueries(cache);
        onCreated(id);
      },
    }),
  );
};

const ExistingApplicant = ({ contact }: { contact: Contact }) => {
  const { t } = useTranslation('mto');

  return (
    <PanelField label={t('application.applicant', 'Applicant')} icon={IconUser}>
      {contact.name}
    </PanelField>
  );
};

type RegistrationDraftProps = Omit<TRecordDraftProps, 'defaults'> & {
  preferred?: RegistrationMembershipTypeId;
  fixedType?: ContactType;
  initialApplicant?: Contact;
};

const RegistrationDraft = ({
  preferred,
  fixedType,
  initialApplicant,
  onCreated,
  onCancel,
}: RegistrationDraftProps) => {
  const { t } = useTranslation('mto');

  const [contactType, setContactType] = useState<ContactType>(
    () => fixedType ?? (preferred && customer.includes(preferred) ? 'customer' : 'company'),
  );

  const [draft, setDraft] = useState(() => (initialApplicant ? draftOf(initialApplicant) : null));
  const [section, setSection] = useState('general');

  const create = useCreateApplication(onCreated);

  const selectApplicant = (contact: Contact) => {
    if (create.isPending) return;

    create.reset();
    setDraft(draftOf(contact));
    setSection('general');
  };

  const changeContactType = (type: ContactType) => {
    if (create.isPending || contactType === type) return;

    create.reset();
    setContactType(type);
    setDraft(null);
  };

  const picker = initialApplicant ? (
    <ExistingApplicant contact={initialApplicant} />
  ) : (
    <ApplicantPicker
      contactType={contactType}
      fixedContactType={Boolean(fixedType || preferred)}
      membershipTypeId={preferred}
      selected={draft?.applicant ?? null}
      onApplicant={selectApplicant}
      onRegistration={onCreated}
      onContactType={changeContactType}
    />
  );

  if (!draft)
    return (
      <ApplicantStage
        contactType={contactType}
        preferred={preferred}
        picker={picker}
        onSelected={selectApplicant}
        onClose={onCancel}
      />
    );

  const { applicant } = draft;

  return (
    <ApplicationForm
      key={applicant.contactId}
      membershipTypeId={applicant.membershipTypeId}
      initial={draft.answers}
      initialBranches={draft.branchIds}
      section={section}
      onSection={setSection}
      mode="answers"
      uploadTarget={{
        purpose: 'create',
        contactType: applicant.contactType,
        contactId: applicant.contactId,
      }}
      onSubmit={(answers, branchIds) =>
        create.mutate({
          contactType: applicant.contactType,
          contactId: applicant.contactId,
          answers,
          branchIds,
        })
      }
      onClose={onCancel}
      saveLabel={t('application.submit', 'Submit')}
      error={create.error}
      saving={create.isPending}
      general={picker}
    />
  );
};

const ApplicantStage = ({
  contactType,
  preferred,
  picker,
  onSelected,
  onClose,
}: {
  contactType: ContactType;
  preferred?: RegistrationMembershipTypeId;
  picker: ReactNode;
  onSelected: (contact: Contact) => void;
  onClose: () => void;
}) => {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-w-0 flex-col gap-1 border-b px-3 py-2">
        {picker}
        <NewApplicantContact
          contactType={contactType}
          membershipTypeId={preferred}
          onCreated={onSelected}
        />
      </div>
      <ApplicationFooter busy={false} onClose={onClose} />
    </div>
  );
};

export const RegistrationAnswers = ({
  application,
  canEdit,
  canEditProfile,
  children,
  archive,
  onClose,
}: {
  application: Application;
  canEdit: boolean;
  canEditProfile: boolean;
  children: ReactNode;
  archive?: ReactNode;
  onClose: () => void;
}) => {
  const { t } = useTranslation('mto');
  const cache = useQueryClient();
  const [revision, setRevision] = useState(0);
  const [section, setSection] = useState('general');
  const mode = canEdit ? 'answers' : canEditProfile ? 'profile' : 'view';

  const complete = async () => {
    toast({ title: t('saved', 'Saved') });
    await invalidateRegistrationQueries(cache);
    setRevision((current) => current + 1);
  };

  const update = useMutation(
    orpc.registrations.updateAnswers.mutationOptions({ onSuccess: complete }),
  );

  const profile = useMutation(
    orpc.registrations.updateProfile.mutationOptions({ onSuccess: complete }),
  );

  const change = mode === 'profile' ? profile : update;

  return (
    <ApplicationForm
      key={`${mode}-${revision}`}
      membershipTypeId={application.membershipTypeId}
      id={application.id}
      existing
      initial={application.answers ?? emptyAnswers}
      initialBranches={application.branchIds}
      section={section}
      onSection={setSection}
      mode={mode}
      uploadTarget={mode === 'view' ? undefined : { id: application.id, purpose: mode }}
      onSubmit={(answers, branchIds) => {
        if (mode === 'answers') update.mutate({ id: application.id, answers, branchIds });

        if (mode === 'profile' && Object.keys(answers).length)
          profile.mutate({ id: application.id, profile: answers });
      }}
      onClose={onClose}
      saveLabel={t('save', 'Save')}
      error={change.error}
      saving={change.isPending}
      general={children}
      footerStart={archive}
    />
  );
};
