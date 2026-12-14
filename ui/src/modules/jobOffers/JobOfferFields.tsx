import {
  type Icon,
  IconBriefcase,
  IconBuilding,
  IconCalendar,
  IconCash,
  IconCircleCheck,
  IconCurrency,
  IconFileDescription,
  IconLink,
  IconListCheck,
  IconMail,
  IconMapPin,
  IconPhone,
  IconPhoto,
  IconTag,
} from '@tabler/icons-react';
import { PanelField, PanelFormRow, PanelSection, readImage, Select, Switch } from 'erxes-ui';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { LogoField, type useLogoUpload } from '~/components/LogoField.tsx';
import { JobOfferPostedByField } from './JobOfferPostedBy.tsx';
import { LongTextRow, TextRow } from './JobOfferTextRows.tsx';
import {
  isJobClosed,
  type JobOffer,
  type JobOfferAccess,
  JOB_EMPLOYMENT_TYPES,
  JOB_STATUSES,
  useJobOfferLabels,
} from './useJobOffers.ts';

const Choices = <Value extends string>({
  name,
  label,
  icon,
  value,
  options,
  labels,
  readOnly,
}: {
  name: keyof JobOffer;
  label: string;
  icon: Icon;
  value: Value;
  options: Value[];
  labels: Record<Value, string>;
  readOnly?: boolean;
}) => {
  const id = useId();

  if (readOnly)
    return (
      <PanelField label={label} icon={icon}>
        {labels[value]}
      </PanelField>
    );

  return (
    <PanelFormRow label={label} icon={icon} required htmlFor={id}>
      <Select name={name} defaultValue={value}>
        <Select.Trigger id={id} variant="bordered">
          <Select.Value />
        </Select.Trigger>
        <Select.Content>
          {options.map((option) => (
            <Select.Item key={option} value={option}>
              {labels[option]}
            </Select.Item>
          ))}
        </Select.Content>
      </Select>
    </PanelFormRow>
  );
};

interface OfferFields {
  offer?: JobOffer;
  readOnly?: boolean;
}

export const GeneralFields = ({
  offer,
  access,
  readOnly,
}: OfferFields & { access?: JobOfferAccess }) => {
  const { t } = useTranslation('mto');
  const labels = useJobOfferLabels();

  return (
    <PanelSection title={t('job-general', 'General information')}>
      <TextRow
        readOnly={readOnly}
        name="title"
        label={t('job-title', 'Title')}
        icon={IconTag}
        value={offer?.title}
        maxLength={200}
        required
        pattern=".*\S.*"
      />
      <TextRow
        readOnly={readOnly}
        name="slug"
        label={t('job-slug', 'URL slug')}
        icon={IconLink}
        value={offer?.slug}
        maxLength={80}
        pattern="[a-zA-Z0-9]+(-[a-zA-Z0-9]+)*"
        hint={t('job-slug-hint', 'Leave blank to generate from the title.')}
      />
      <Choices
        readOnly={readOnly}
        name="status"
        label={t('job-status', 'Status')}
        icon={IconCircleCheck}
        value={offer?.status ?? 'draft'}
        options={JOB_STATUSES}
        labels={labels.status}
      />
      <JobOfferPostedByField offer={offer} access={access} readOnly={readOnly} />
      <Choices
        readOnly={readOnly}
        name="employmentType"
        label={t('job-employment-type', 'Employment type')}
        icon={IconBriefcase}
        value={offer?.employmentType ?? 'full_time'}
        options={JOB_EMPLOYMENT_TYPES}
        labels={labels.employment}
      />
      <TextRow
        readOnly={readOnly}
        name="location"
        label={t('job-location', 'Location')}
        icon={IconMapPin}
        value={offer?.location}
        maxLength={200}
      />
      <TextRow
        readOnly={readOnly}
        name="deadline"
        label={t('job-deadline', 'Application deadline')}
        icon={IconCalendar}
        type="date"
        value={offer?.deadline}
      />
      {offer && isJobClosed(offer) && (
        <PanelField label={t('job-applications', 'Applications')} icon={IconCalendar}>
          {labels.closed}
        </PanelField>
      )}
    </PanelSection>
  );
};

export const CompanyFields = ({
  offer,
  image,
  readOnly,
}: OfferFields & { image?: ReturnType<typeof useLogoUpload> }) => {
  const { t } = useTranslation('mto');

  return (
    <PanelSection title={t('job-company', 'Company')}>
      <TextRow
        readOnly={readOnly}
        name="companyName"
        label={t('job-company-name', 'Company name')}
        icon={IconBuilding}
        value={offer?.companyName}
        maxLength={200}
      />
      {image ? (
        <LogoField label={t('job-company-logo', 'Company logo')} icon={IconPhoto} image={image} />
      ) : (
        <PanelField label={t('job-company-logo', 'Company logo')} icon={IconPhoto}>
          {offer?.companyLogo && (
            <img src={readImage(offer.companyLogo)} alt="" className="size-10 object-contain" />
          )}
        </PanelField>
      )}
    </PanelSection>
  );
};

export const SalaryFields = ({ offer, error, readOnly }: OfferFields & { error?: string }) => {
  const { t } = useTranslation('mto');
  const id = useId();

  return (
    <PanelSection title={t('job-salary', 'Salary')}>
      <TextRow
        readOnly={readOnly}
        name="salaryMin"
        label={t('job-salary-min', 'Salary from')}
        icon={IconCash}
        type="number"
        value={offer?.salaryMin}
      />
      <TextRow
        readOnly={readOnly}
        name="salaryMax"
        label={t('job-salary-max', 'Salary to')}
        icon={IconCash}
        type="number"
        value={offer?.salaryMax}
        error={error}
      />
      <TextRow
        readOnly={readOnly}
        name="salaryCurrency"
        label={t('job-salary-currency', 'Currency')}
        icon={IconCurrency}
        value={offer?.salaryCurrency ?? 'MNT'}
        maxLength={12}
      />
      {readOnly ? (
        <PanelField label={t('job-salary-negotiable-field', 'Negotiable salary')} icon={IconCash}>
          {offer?.salaryNegotiable ? t('yes', 'Yes') : t('no', 'No')}
        </PanelField>
      ) : (
        <PanelFormRow
          label={t('job-salary-negotiable-field', 'Negotiable salary')}
          icon={IconCash}
          htmlFor={id}
        >
          <Switch id={id} name="salaryNegotiable" defaultChecked={offer?.salaryNegotiable} />
        </PanelFormRow>
      )}
    </PanelSection>
  );
};

export const ContentFields = ({ offer, readOnly }: OfferFields) => {
  const { t } = useTranslation('mto');
  const hint = t('job-one-per-line', 'Enter one item per line.');

  return (
    <PanelSection title={t('job-description', 'Description')}>
      <LongTextRow
        readOnly={readOnly}
        name="summary"
        label={t('job-summary', 'Short description')}
        icon={IconFileDescription}
        value={offer?.summary}
        maxLength={2000}
      />
      <LongTextRow
        readOnly={readOnly}
        name="description"
        label={t('job-description', 'Description')}
        icon={IconFileDescription}
        value={offer?.description}
        maxLength={20_000}
      />
      <LongTextRow
        readOnly={readOnly}
        name="responsibilities"
        label={t('job-responsibilities', 'Responsibilities')}
        icon={IconListCheck}
        value={offer?.responsibilities.join('\n')}
        hint={hint}
      />
      <LongTextRow
        readOnly={readOnly}
        name="requirements"
        label={t('job-requirements', 'Requirements')}
        icon={IconListCheck}
        value={offer?.requirements.join('\n')}
        hint={hint}
      />
      <LongTextRow
        readOnly={readOnly}
        name="benefits"
        label={t('job-benefits', 'Benefits')}
        icon={IconListCheck}
        value={offer?.benefits.join('\n')}
        hint={hint}
      />
    </PanelSection>
  );
};

export const ContactFields = ({ offer, readOnly }: OfferFields) => {
  const { t } = useTranslation('mto');

  return (
    <PanelSection title={t('job-contact', 'Contact information')}>
      <TextRow
        readOnly={readOnly}
        name="contactEmail"
        label={t('job-contact-email', 'Contact email')}
        icon={IconMail}
        type="email"
        value={offer?.contactEmail}
        maxLength={254}
      />
      <TextRow
        readOnly={readOnly}
        name="contactPhone"
        label={t('contact-phone', 'Contact phone')}
        icon={IconPhone}
        type="tel"
        value={offer?.contactPhone}
        maxLength={50}
      />
    </PanelSection>
  );
};
