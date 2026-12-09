import { useQuery } from '@tanstack/react-query';
import { Badge, InfoCard, Spinner, useFormat, useOpenRecord } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { useRegistrationTypeLabels } from '@/contacts/useContacts.ts';
import { orpc } from '~/orpc.ts';
import {
  RegistrationApprovalCard,
  registrationApprovalStage,
} from './RegistrationApprovalCard.tsx';
import { RegistrationPaymentBadge } from './RegistrationPaymentCell.tsx';
import { RegistrationRenewalAnswers } from './RegistrationRenewalAnswers.tsx';
import { RegistrationAnswers } from './RegistrationAnswerForm.tsx';
import { RegistrationArchive, RegistrationPaymentActions } from './ReviewActions.tsx';
import { APPLICATION_TYPE, type Application } from './types.ts';

const useApplication = (id: string) =>
  useQuery(orpc.registrations.get.queryOptions({ input: { id } }));

export const RegistrationTitle = ({ contentId }: { contentId: string }) => {
  const { t } = useTranslation('mto');
  const { data } = useApplication(contentId);

  return <span>{data?.displayName || t('application.title', 'Membership application')}</span>;
};

const DetailRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-start justify-between gap-4 text-sm">
    <dt className="shrink-0 text-muted-foreground">{label}</dt>
    <dd className="min-w-0 text-right font-medium break-words">{children}</dd>
  </div>
);

const PaymentRecord = ({
  paidLabel,
  paidAt,
  referenceLabel,
  reference,
}: {
  paidLabel: string;
  paidAt: Date | null;
  referenceLabel: string;
  reference: string | null;
}) => {
  const { date } = useFormat();

  return (
    <>
      {paidAt && <DetailRow label={paidLabel}>{date(paidAt, 'yyyy-MM-dd HH:mm')}</DetailRow>}
      {reference && <DetailRow label={referenceLabel}>{reference}</DetailRow>}
    </>
  );
};

const ApplicationPayment = ({
  application,
  canManage,
}: {
  application: Application;
  canManage: boolean;
}) => {
  const { t } = useTranslation('mto');
  const { date, number } = useFormat();
  const { joiningFee, membershipValidUntil, renewalFee } = application;

  const approveNote =
    registrationApprovalStage(application) === 'admin' && application.paymentStatus === 'unpaid'
      ? application.customerId
        ? t(
            'application.approve-creates-invoice',
            'Executive director approval creates an online invoice.',
          )
        : t(
            'application.no-user-manual-payment',
            'No user is linked, so no online invoice is created; verify the payment manually.',
          )
      : undefined;

  return (
    <InfoCard title={t('application.payment', 'Payment')}>
      <InfoCard.Content>
        <dl className="flex flex-col gap-3">
          <DetailRow label={t('status', 'Status')}>
            <RegistrationPaymentBadge payment={application.paymentStatus} />
          </DetailRow>
          <DetailRow label={t('application.membership-fee', 'Membership fee')}>
            {joiningFee ? `${number(joiningFee)} ₮` : '—'}
          </DetailRow>
          <PaymentRecord
            paidLabel={t('application.paid-at', 'Paid on')}
            paidAt={application.paidAt}
            referenceLabel={t('application.payment-reference', 'Payment reference')}
            reference={application.paymentReference}
          />
          {membershipValidUntil && (
            <DetailRow label={t('application.valid-until', 'Valid until')}>
              <span className="inline-flex items-center gap-2">
                {date(membershipValidUntil, 'yyyy-MM-dd')}
                {application.status === 'expired' && (
                  <Badge variant="warning">{t('application.expired', 'Expired')}</Badge>
                )}
              </span>
            </DetailRow>
          )}
          {renewalFee ? (
            <DetailRow label={t('application.renewal-fee', 'Renewal fee')}>
              {`${number(renewalFee)} ₮`}
            </DetailRow>
          ) : null}
          <PaymentRecord
            paidLabel={t('application.renewed-at', 'Renewed on')}
            paidAt={application.renewedAt}
            referenceLabel={t('application.renewal-reference', 'Renewal reference')}
            reference={application.renewalReference}
          />
        </dl>
        {approveNote && <p className="text-xs text-muted-foreground">{approveNote}</p>}
        {canManage && <RegistrationPaymentActions application={application} />}
      </InfoCard.Content>
    </InfoCard>
  );
};

const ApplicationSummary = ({
  application,
  canManage,
}: {
  application: Application;
  canManage: boolean;
}) => {
  const { t } = useTranslation('mto');
  const { date } = useFormat();
  const labels = useRegistrationTypeLabels();
  const { archivedAt } = application;
  const dateTime = (value: Date) => date(value, 'yyyy-MM-dd HH:mm');

  const membership = Object.entries(labels).find(
    ([id]) => id === application.membershipTypeId,
  )?.[1];

  return (
    <div className="grid gap-4 @lg:grid-cols-2">
      <InfoCard title={t('application.information', 'Registration information')}>
        <InfoCard.Content>
          <dl className="flex flex-col gap-3">
            <DetailRow label={t('application.type', 'Type')}>
              {membership ?? application.membershipTypeId}
            </DetailRow>
            {application.registrationNumber && (
              <DetailRow label={t('application.registration-number', 'Registration number')}>
                {application.registrationNumber}
              </DetailRow>
            )}
            <DetailRow label={t('application.submitted', 'Submitted')}>
              {dateTime(application.createdAt)}
            </DetailRow>
            <DetailRow label={t('application.modified', 'Last modified')}>
              {dateTime(application.updatedAt)}
            </DetailRow>
            {archivedAt && (
              <DetailRow label={t('application.archived', 'Archived')}>
                {dateTime(archivedAt)}
              </DetailRow>
            )}
          </dl>
        </InfoCard.Content>
      </InfoCard>
      <ApplicationPayment application={application} canManage={canManage} />
    </div>
  );
};

export const RegistrationDetail = ({
  contentId,
  onDismiss,
}: {
  contentId: string;
  onDismiss?: () => void;
}) => {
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
      archive={access.data?.canManage ? <RegistrationArchive application={data} /> : undefined}
    >
      <RegistrationApprovalCard
        application={data}
        canManage={Boolean(access.data?.canManage)}
        isCeo={Boolean(access.data?.isCeo)}
      />
      <ApplicationSummary application={data} canManage={Boolean(access.data?.canManage)} />
      <RegistrationRenewalAnswers application={data} />
    </RegistrationAnswers>
  );
};
