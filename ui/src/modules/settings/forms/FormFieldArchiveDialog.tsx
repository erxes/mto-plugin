import { AlertDialog, toast } from 'erxes-ui';
import { useAtom, useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import type { RegistrationMembershipTypeId } from '@/contacts/useContacts.ts';
import {
  archivedChange,
  archivedGroupChange,
  type FormChange,
  removedChange,
  removedGroupChange,
} from './formFieldChanges.ts';
import { type ArchiveTarget, archiveTargetState } from './states.ts';
import { useEditFormField } from './useFormFieldMutations.ts';

export const useOpenArchiveTarget = () => {
  const { t } = useTranslation('mto');
  const setTarget = useSetAtom(archiveTargetState);

  return (target: ArchiveTarget, dependents: string[]) => {
    const [dependent] = dependents;

    if (dependent !== undefined) {
      toast({
        title:
          target.kind === 'group'
            ? t('settings.forms.removeGroupBlocked', 'This group cannot be removed')
            : t('settings.forms.removeBlocked', 'This question cannot be removed'),
        description: t(
          'settings.forms.removeBlockedBy',
          'The condition of "{{name}}" depends on its answer. Change that condition first.',
          { name: dependent },
        ),
        variant: 'warning',
      });

      return;
    }

    setTarget(target);
  };
};

const archiveOf = (target: ArchiveTarget): FormChange =>
  target.kind === 'group'
    ? archivedGroupChange(target.key, true)
    : archivedChange(target.keys, true);

const removeOf = (target: ArchiveTarget): FormChange =>
  target.kind === 'group' ? removedGroupChange(target.key) : removedChange(target.keys);

export const FormFieldArchiveDialog = ({ type }: { type: RegistrationMembershipTypeId }) => {
  const { t } = useTranslation('mto');
  const [target, setTarget] = useAtom(archiveTargetState);
  const { mutate, isPending } = useEditFormField(type);
  const close = () => setTarget(null);

  return (
    <AlertDialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <AlertDialog.Content>
        <AlertDialog.Header>
          <AlertDialog.Title>
            {target?.archived
              ? t('settings.forms.deleteTitle', 'Delete {{label}}?', { label: target.label })
              : t('settings.forms.removeTitle', 'Remove {{label}}?', { label: target?.label })}
          </AlertDialog.Title>
          <AlertDialog.Description>
            {target?.archived
              ? t(
                  'settings.forms.deleteHint',
                  'It leaves the form for good. Answers already given stay in the registrations.',
                )
              : t(
                  'settings.forms.removeHint',
                  'Archive hides it from the form and keeps its settings, so it can be restored. Delete removes it for good. Answers already given stay in the registrations either way.',
                )}
          </AlertDialog.Description>
        </AlertDialog.Header>
        <AlertDialog.Footer>
          <AlertDialog.Cancel>{t('settings.forms.cancel', 'Cancel')}</AlertDialog.Cancel>
          {target && !target.archived && (
            <AlertDialog.Action
              variant="secondary"
              disabled={isPending}
              onClick={() => mutate(archiveOf(target))}
            >
              {t('settings.forms.archive', 'Archive')}
            </AlertDialog.Action>
          )}
          {target && (
            <AlertDialog.Action
              variant="destructive"
              disabled={isPending}
              onClick={() => mutate(removeOf(target))}
            >
              {t('settings.forms.delete', 'Delete')}
            </AlertDialog.Action>
          )}
        </AlertDialog.Footer>
      </AlertDialog.Content>
    </AlertDialog>
  );
};
