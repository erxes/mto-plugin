import {
  IconCalendar,
  IconClipboardCheck,
  IconCurrencyTugrik,
  IconFile,
  IconListDetails,
} from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import {
  Badge,
  Button,
  PanelField,
  PanelSection,
  Spinner,
  useFormat,
  useOpenRecord,
} from 'erxes-ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { orpc } from '~/orpc.ts';
import { RegistrationPaymentBadge } from './RegistrationPaymentCell.tsx';
import { RegistrationAnswers } from './RegistrationAnswerForm.tsx';
import { RegistrationArchive, ReviewActions } from './ReviewActions.tsx';
import {
  APPLICATION_TYPE,
  type Application,
  registrationStatusVariant,
  useStaffStatusLabels,
  useStatusLabels,
} from './types.ts';

const useApplication = (id: string) =>
  useQuery(orpc.registrations.get.queryOptions({ input: { id } }));

export const RegistrationTitle = ({ contentId }: { contentId: string }) => {
  const { t } = useTranslation('mto');
  const { data } = useApplication(contentId);

  return <span>{data?.displayName || t('application.title', 'Membership application')}</span>;
};

const Attachment = ({ id, fileId }: { id: string; fileId: string }) => {
  const { t } = useTranslation('mto');
  const [requested, setRequested] = useState(false);

  const { data, isFetching, error } = useQuery(
    orpc.registrations.attachment.queryOptions({ input: { id, fileId }, enabled: requested }),
  );

  return (
    <PanelField label={t('application.attachment', 'Attachment')} icon={IconFile}>
      {data ? (
        <a href={data.url} target="_blank" rel="noreferrer" className="underline">
          {data.name}
        </a>
      ) : (
        <Button
          size="sm"
          variant="outline"
          disabled={isFetching}
          onClick={() => setRequested(true)}
        >
          {t('application.load-attachment', 'Load attachment')}
        </Button>
      )}
      {error && (
        <span role="alert" className="text-sm text-destructive-text">
          {error.message}
        </span>
      )}
    </PanelField>
  );
};

const ApplicationSummary = ({ application }: { application: Application }) => {
  const { t } = useTranslation('mto');
  const { dateTime, currency } = useFormat();
  const labels = useRegistrationTypeLabels();
  const statuses = useStatusLabels();
  const staffStatuses = useStaffStatusLabels();
  const { staffStatus, status } = application;

  const membership = Object.entries(labels).find(
    ([id]) => id === application.membershipTypeId,
  )?.[1];

  return (
    <PanelSection title={t('application.title', 'Membership application')}>
      <PanelField label={t('registration-type', 'Registration type')} icon={IconListDetails}>
        {membership ?? application.membershipTypeId}
      </PanelField>
      <PanelField label={t('status', 'Status')} icon={IconClipboardCheck}>
        <Badge variant={registrationStatusVariant(staffStatus ?? status)}>
          {staffStatus ? staffStatuses[staffStatus] : statuses[status]}
        </Badge>
      </PanelField>
      <PanelField
        label={t('application.payment-status', 'Payment status')}
        icon={IconCurrencyTugrik}
      >
        <RegistrationPaymentBadge payment={application.paymentStatus} />
      </PanelField>
      {application.joiningFee !== null && (
        <PanelField label={t('application.joining-fee', 'Joining fee')} icon={IconCurrencyTugrik}>
          {currency(application.joiningFee, 'MNT')}
        </PanelField>
      )}
      {application.adminApprovedAt && (
        <PanelField
          label={t('application.admin-approved', 'Admin approved')}
          icon={IconClipboardCheck}
        >
          {dateTime(application.adminApprovedAt)}
        </PanelField>
      )}
      {application.ceoApprovedAt && (
        <PanelField
          label={t('application.ceo-approved', 'Executive director approved')}
          icon={IconClipboardCheck}
        >
          {dateTime(application.ceoApprovedAt)}
        </PanelField>
      )}
      {application.paidAt && (
        <PanelField label={t('application.paid', 'Paid')} icon={IconCurrencyTugrik}>
          {dateTime(application.paidAt)}
        </PanelField>
      )}
      {application.membershipValidUntil && (
        <PanelField label={t('application.valid-through', 'Valid through')} icon={IconCalendar}>
          {dateTime(application.membershipValidUntil)}
        </PanelField>
      )}
      {application.rejectionReason && (
        <PanelField label={t('rejection-reason', 'Rejection reason')} icon={IconListDetails}>
          {application.rejectionReason}
        </PanelField>
      )}
    </PanelSection>
  );
};

export const RegistrationDetail = ({
  contentId,
  onDismiss,
}: {
  contentId: string;
  onDismiss?: () => void;
}) => {
  const { t } = useTranslation('mto');
  const { data, error, isPending } = useApplication(contentId);
  const access = useQuery(orpc.registrations.access.queryOptions({ input: {} }));
  const { dismiss } = useOpenRecord();
  const location = useLocation();
  const navigate = useNavigate();

  if (isPending) return <Spinner />;

  if (error) return <p role="alert">{error.message}</p>;

  if (!data) return null;

  const canEditAnswers = Boolean(
    access.data?.canManage &&
    data.contactId &&
    !data.archivedAt &&
    !data.adminApprovedAt &&
    !data.joiningInvoicePending &&
    (data.status === 'admin_pending' || data.status === 'rejected'),
  );

  const canEditProfile = Boolean(
    access.data?.canManage &&
    data.contactType === 'company' &&
    !data.archivedAt &&
    data.adminApprovedAt,
  );

  const onClose = () => {
    if (onDismiss) {
      onDismiss();

      return;
    }

    if (location.pathname === `/mto/registrations/${encodeURIComponent(contentId)}`) {
      void navigate('/mto/registrations');

      return;
    }

    dismiss({ contentType: APPLICATION_TYPE, contentId });
  };

  return (
    <RegistrationAnswers
      key={contentId}
      application={data}
      canEdit={canEditAnswers}
      canEditProfile={canEditProfile}
      onClose={onClose}
      archive={
        access.data?.canManage && !data.archivedAt ? (
          <RegistrationArchive application={data} />
        ) : undefined
      }
    >
      <ApplicationSummary application={data} />
      {access.data?.canManage && (
        <ReviewActions key={contentId} application={data} isCeo={access.data.isCeo} />
      )}
      {data.fileIds.length > 0 && (
        <PanelSection title={t('application.attachments', 'Attachments')}>
          {data.fileIds.map((id) => (
            <Attachment key={id} id={contentId} fileId={id} />
          ))}
        </PanelSection>
      )}
    </RegistrationAnswers>
  );
};
