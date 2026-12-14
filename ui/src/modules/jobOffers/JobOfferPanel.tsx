import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  oneOf,
  PanelFormLayout,
  Skeleton,
  Spinner,
  textOf,
  toast,
  type TRecordDraftProps,
  type TRecordSlotProps,
} from 'erxes-ui';
import { type SubmitEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLogoUpload } from '~/components/LogoField.tsx';
import { orpc } from '~/orpc.ts';
import {
  CompanyFields,
  ContactFields,
  ContentFields,
  GeneralFields,
  SalaryFields,
} from './JobOfferFields.tsx';
import {
  canEditJobOffer,
  type JobOffer,
  type JobOfferAccess,
  JOB_EMPLOYMENT_TYPES,
  JOB_STATUSES,
  NO_BRANCH,
  useJobOffer,
  useJobOfferAccess,
} from './useJobOffers.ts';

const fieldsOf = (form: FormData) => {
  const text = (name: string) => textOf(form.get(name)).trim();
  const amount = (name: string) => (text(name) === '' ? null : Number(text(name)));

  const branchId = form.has('branchId') ? text('branchId') : undefined;

  const lines = (name: string) =>
    text(name)
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

  return {
    title: text('title'),
    slug: text('slug'),
    status: oneOf(JOB_STATUSES, text('status')),
    companyName: text('companyName'),
    location: text('location'),
    employmentType: oneOf(JOB_EMPLOYMENT_TYPES, text('employmentType')),
    salaryMin: amount('salaryMin'),
    salaryMax: amount('salaryMax'),
    salaryCurrency: text('salaryCurrency'),
    salaryNegotiable: form.has('salaryNegotiable'),
    deadline: text('deadline') || null,
    summary: text('summary'),
    description: text('description'),
    responsibilities: lines('responsibilities'),
    requirements: lines('requirements'),
    benefits: lines('benefits'),
    contactEmail: text('contactEmail'),
    contactPhone: text('contactPhone'),
    ...(branchId === undefined ? {} : { branchId: branchId === NO_BRANCH ? null : branchId }),
  };
};

const JobOfferForm = ({
  offer,
  access,
  onSaved,
  onCancel,
}: {
  offer?: JobOffer;
  access: JobOfferAccess;
  onSaved: (id: string) => void;
  onCancel: () => void;
}) => {
  const { t } = useTranslation('mto');
  const image = useLogoUpload(offer?.companyLogo);
  const queryClient = useQueryClient();
  const [salaryError, setSalaryError] = useState<string>();

  const saved = (row: JobOffer) => {
    queryClient.setQueryData(orpc.jobOffers.get.queryKey({ input: { id: row.id } }), row);
    void queryClient.invalidateQueries({ queryKey: orpc.jobOffers.key() });
    toast({ title: t('saved', 'Saved') });
    onSaved(row.id);
  };

  const create = useMutation(orpc.jobOffers.create.mutationOptions({ onSuccess: saved }));
  const update = useMutation(orpc.jobOffers.update.mutationOptions({ onSuccess: saved }));
  const mutation = offer ? update : create;

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (image.uploading || mutation.isPending) return;

    const input = { ...fieldsOf(new FormData(event.currentTarget)), companyLogo: image.value };

    if (input.salaryMin !== null && input.salaryMax !== null && input.salaryMin > input.salaryMax) {
      setSalaryError(t('job-salary-range', 'Salary from must not be greater than salary to.'));

      return;
    }

    setSalaryError(undefined);

    if (offer) update.mutate({ id: offer.id, ...input });
    else create.mutate(input);
  };

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <PanelFormLayout onCancel={onCancel} saving={mutation.isPending || image.uploading}>
        <GeneralFields offer={offer} access={access} />
        <CompanyFields offer={offer} image={image} />
        <SalaryFields offer={offer} error={salaryError} />
        <ContentFields offer={offer} />
        <ContactFields offer={offer} />
        {mutation.error && (
          <p role="alert" className="text-xs text-destructive">
            {mutation.error.message}
          </p>
        )}
      </PanelFormLayout>
    </form>
  );
};

export const JobOfferNew = ({ onCreated, onCancel }: TRecordDraftProps) => {
  const { t } = useTranslation('mto');
  const access = useJobOfferAccess();

  if (access.isPending) return <Spinner area="lg" />;

  return access.data?.canManage ? (
    <JobOfferForm access={access.data} onSaved={onCreated} onCancel={onCancel} />
  ) : (
    <p role="alert" className="p-3 text-xs text-destructive">
      {access.error?.message ??
        t('manage-permission-required', 'You do not have permission to make this change.')}
    </p>
  );
};

export const JobOfferTitle = ({ contentId }: TRecordSlotProps) => {
  const offer = useJobOffer(contentId);

  if (offer.isPending) return <Skeleton className="h-4 w-32" />;

  return <span className="truncate">{offer.data?.title ?? offer.error?.message}</span>;
};

export const JobOfferDetail = ({ contentId }: TRecordSlotProps) => {
  const access = useJobOfferAccess();
  const offer = useJobOffer(contentId);
  const [revision, setRevision] = useState(0);
  const reset = () => setRevision((value) => value + 1);

  if (offer.isPending || access.isPending) return <Spinner area="lg" />;

  if (offer.isError)
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {offer.error.message}
      </p>
    );

  if (!access.data || !canEditJobOffer(access.data, offer.data)) {
    return (
      <>
        <GeneralFields offer={offer.data} readOnly />
        <CompanyFields offer={offer.data} readOnly />
        <SalaryFields offer={offer.data} readOnly />
        <ContentFields offer={offer.data} readOnly />
        <ContactFields offer={offer.data} readOnly />
      </>
    );
  }

  return (
    <JobOfferForm
      key={`${contentId}:${revision}`}
      offer={offer.data}
      access={access.data}
      onSaved={reset}
      onCancel={reset}
    />
  );
};
