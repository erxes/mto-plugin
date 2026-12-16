import { IconBriefcase } from '@tabler/icons-react';
import { Checkbox, PanelField } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { type Contact, useUpdateContact } from './useContacts.ts';

export const ContactWorkAvailabilityField = ({
  contact,
  canManage,
}: {
  contact: Contact;
  canManage: boolean;
}) => {
  const { t } = useTranslation('mto');
  const update = useUpdateContact('customer');
  const label = t('available-for-work', 'Available for work');

  return (
    <PanelField label={label} icon={IconBriefcase} cell={false}>
      <Checkbox
        className="mx-2"
        aria-label={label}
        checked={contact.availableForWork}
        disabled={!canManage || update.isPending}
        onCheckedChange={(checked) =>
          update.mutate({ contactId: contact.contactId, availableForWork: checked })
        }
      />
      {update.error && (
        <p role="alert" className="px-2 text-xs text-destructive">
          {update.error.message}
        </p>
      )}
    </PanelField>
  );
};
