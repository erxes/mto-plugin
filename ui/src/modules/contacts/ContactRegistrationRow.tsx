import { IconTrash } from '@tabler/icons-react';
import { DropdownMenu, RecordTableInlineCell, useConfirm, useOpenRecord } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { ContentRowMenu } from '~/components/ContentRowMenu.tsx';
import { RecordLinkCell } from '~/components/RecordLinkCell.tsx';
import { CONTACT_RECORD_TYPES, type ContactListItem, useRemoveContact } from './useContacts.ts';

export type RegistrationActions = {
  canView: boolean;
  canManage: boolean;
  showApplicationDetails: boolean;
  open: (contact: ContactListItem) => void;
};

export const ContactActions = ({
  contact,
  canManage,
  registrations,
}: {
  contact: ContactListItem;
  canManage: boolean;
  registrations: RegistrationActions;
}) => {
  const { t } = useTranslation('mto');
  const { open } = useOpenRecord();
  const { confirm } = useConfirm();
  const remove = useRemoveContact(contact.contactType);
  const contentType = CONTACT_RECORD_TYPES[contact.contactType];

  const ask = () =>
    void confirm({
      message: t('remove-contact-confirm', 'Remove {{name}} from MTO? erxes keeps the record.', {
        name: contact.name,
      }),
    }).then(() => remove.mutate({ contactId: contact.contactId }));

  return (
    <ContentRowMenu label={t('record-actions', 'Record actions')}>
      {canOpenRegistration(contact, registrations) && (
        <DropdownMenu.Item onClick={() => registrations.open(contact)}>
          {contact.applicationId
            ? t('application.open-registration', 'Open registration')
            : t('application.start-registration', 'Start registration')}
        </DropdownMenu.Item>
      )}
      <DropdownMenu.Item onClick={() => open({ contentType, contentId: contact.contactId })}>
        {t('application.open-contact', 'Open contact')}
      </DropdownMenu.Item>
      {canManage && (
        <DropdownMenu.Item variant="destructive" disabled={remove.isPending} onClick={ask}>
          <IconTrash />
          {t('remove', 'Remove')}
        </DropdownMenu.Item>
      )}
    </ContentRowMenu>
  );
};

const canOpenRegistration = (contact: ContactListItem, actions: RegistrationActions) =>
  (actions.canView && Boolean(contact.applicationId)) || actions.canManage;

export const ContactName = ({
  contact,
  registrations,
}: {
  contact: ContactListItem;
  registrations: RegistrationActions;
}) =>
  canOpenRegistration(contact, registrations) ? (
    <RecordTableInlineCell>
      <RecordTableInlineCell.Anchor>
        <button
          type="button"
          className="w-full truncate text-left"
          onClick={() => registrations.open(contact)}
        >
          {(registrations.showApplicationDetails && contact.applicationDisplayName) || contact.name}
        </button>
      </RecordTableInlineCell.Anchor>
    </RecordTableInlineCell>
  ) : (
    <RecordLinkCell contentType={CONTACT_RECORD_TYPES[contact.contactType]} id={contact.contactId}>
      <span className="truncate">{contact.name}</span>
    </RecordLinkCell>
  );
