import { AlertDialog } from 'erxes-ui';
import { createContext, useCallback, useContext, useLayoutEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

type DismissAction = () => void;

export type RegistrationDismiss = (action: DismissAction) => void;

export const RegistrationDismissScope = createContext<
  ((guard: RegistrationDismiss) => () => void) | null
>(null);

const DiscardRegistrationDialog = ({
  open,
  onDiscard,
  onCancel,
}: {
  open: boolean;
  onDiscard: DismissAction;
  onCancel: DismissAction;
}) => {
  const { t } = useTranslation('mto');

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <AlertDialog.Content>
        <AlertDialog.Header>
          <AlertDialog.Title>
            {t('application.discard-draft', 'Discard unsaved changes?')}
          </AlertDialog.Title>
        </AlertDialog.Header>
        <AlertDialog.Footer>
          <AlertDialog.Cancel>{t('application.keep-editing', 'Keep editing')}</AlertDialog.Cancel>
          <AlertDialog.Action variant="destructive" onClick={onDiscard}>
            {t('application.discard', 'Discard')}
          </AlertDialog.Action>
        </AlertDialog.Footer>
      </AlertDialog.Content>
    </AlertDialog>
  );
};

export const useRegistrationDismiss = (dirty: boolean, busy: boolean) => {
  const register = useContext(RegistrationDismissScope);
  const [pending, setPending] = useState<DismissAction | null>(null);

  const request = useCallback<RegistrationDismiss>(
    (action) => {
      if (busy) return;

      if (dirty) setPending((current) => current ?? action);
      else action();
    },
    [busy, dirty],
  );

  useLayoutEffect(() => register?.(request), [register, request]);

  const cancel = () => setPending(null);

  return {
    request,
    dialog: (
      <DiscardRegistrationDialog
        open={pending !== null}
        onCancel={cancel}
        onDiscard={() => {
          cancel();

          if (!busy) pending?.();
        }}
      />
    ),
  };
};
