import { useQuery } from '@tanstack/react-query';
import { Spinner, type TRecordSlotProps, useRecordPanel } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { RegistrationDetail } from '@/registrationReview/RegistrationReviewPanel.tsx';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { contactProcedures, contactTypeOf } from './useContacts.ts';

const ContactForms = ({ contentType, contentId }: TRecordSlotProps) => {
  const { t } = useTranslation('mto');
  const panel = useRecordPanel();

  const registration = useQuery(
    contactProcedures(contactTypeOf(contentType)).registration.queryOptions({
      input: { contactId: contentId },
    }),
  );

  return (
    <div className="absolute inset-0 flex flex-col">
      {registration.isPending ? (
        <Spinner area="lg" />
      ) : registration.isError ? (
        <p role="alert" className="p-3 text-xs text-destructive">
          {registration.error.message}
        </p>
      ) : registration.data.id ? (
        <RegistrationDetail contentId={registration.data.id} onDismiss={panel?.close} />
      ) : (
        <p className="p-3 text-xs text-muted-foreground">
          {t('application.no-forms', 'No registration form has been filled in yet.')}
        </p>
      )}
    </div>
  );
};

export const ContactFormsTab = (props: TRecordSlotProps) => {
  const { t } = useTranslation('mto');

  if (!useMtoCan()('registration.view')) {
    return (
      <p role="alert" className="p-3 text-xs text-destructive">
        {t('view-permission-required', 'You do not have permission to see this.')}
      </p>
    );
  }

  return <ContactForms {...props} />;
};
