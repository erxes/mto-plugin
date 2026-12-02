import { AlertDialog, toast } from 'erxes-ui';
import { useAtom, useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';
import type { RegistrationMembershipTypeId } from '@/contacts/useContacts.ts';
import {
  archivedChange,
  archivedGroupChange,
  archivedTabChange,
  type FormChange,
  hiddenChange,
  removedChange,
  removedGroupChange,
  removedTabChange,
} from './formFieldChanges.ts';
import { type ArchiveTarget, archiveTargetState } from './states.ts';
import { useEditFormField } from './useFormFieldMutations.ts';

export const useOpenArchiveTarget = () => {
  const { t } = useTranslation('mto');
  const setTarget = useSetAtom(archiveTargetState);

  const titles = {
    fields: t('settings.forms.removeBlocked', 'This question cannot be removed'),
    group: t('settings.forms.removeGroupBlocked', 'This group cannot be removed'),
    tab: t('settings.forms.removeTabBlocked', 'This tab cannot be removed'),
  };

  return (target: ArchiveTarget, dependents: string[], reason?: string) => {
    const [dependent] = dependents;

    if (reason !== undefined || dependent !== undefined) {
      toast({
        title: titles[target.kind],
        description:
          reason ??
          t(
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

const archiveOf = (target: ArchiveTarget): FormChange => {
  if (target.kind === 'tab') return archivedTabChange(target.key, true);

  if (target.kind === 'group') return archivedGroupChange(target.key, true);

  return target.rows ? hiddenChange(target.rows) : archivedChange(target.keys, true);
};

const removeOf = (target: ArchiveTarget): FormChange => {
  if (target.kind === 'tab') return removedTabChange(target.key);

  if (target.kind === 'group') return removedGroupChange(target.key);

  return removedChange(target.keys);
};

export const FormFieldArchiveDialog = ({ type }: { type: RegistrationMembershipTypeId }) => {
  const { t } = useTranslation('mto');
  const [target, setTarget] = useAtom(archiveTargetState);
  const { mutate, isPending } = useEditFormField(type);
  const close = () => setTarget((current) => current && { ...current, closed: true });

  return (
    <AlertDialog
      open={target !== null && !target.closed}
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
            {target?.kind === 'fields' && target.rows
              ? t(
                  'settings.forms.removeBuiltInFieldHint',
                  'It comes with the form, so it cannot be deleted. Archive hides it from the form; turn Shown back on to restore it. Answers already given stay in the registrations.',
                )
              : target?.builtIn
                ? t(
                    'settings.forms.removeBuiltInHint',
                    'It comes with the form, so it cannot be deleted. Archive hides it from the form; restore it from Archived. Answers already given stay in the registrations.',
                  )
                : target?.archived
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
          {target && !target.builtIn && (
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
