import { IconMaximize } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Button, Sheet, Spinner } from 'erxes-ui';
import { lazy, Suspense, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  type ContactType,
  type RegistrationMembershipTypeId,
  useRegistrationTypeLabels,
} from '@/contacts/useContacts.ts';
import { orpc } from '~/orpc.ts';
import {
  RegistrationDismissScope,
  type RegistrationDismiss,
} from './forms/registrationDismiss.tsx';
import { RegistrationHeaderActions } from './RegistrationHeaderActions.tsx';
import { APPLICATION_TYPE } from './types.ts';

const RegistrationNew = lazy(async () => ({
  default: (await import('./RegistrationAnswerForm.tsx')).RegistrationNew,
}));

const RegistrationDetail = lazy(async () => ({
  default: (await import('./RegistrationReviewPanel.tsx')).RegistrationDetail,
}));

export const useRegistrationEditor = () => {
  const [params, setParams] = useSearchParams();
  const selected = params.get('application');
  const applicantId = params.get('applicant');

  const setSelected = (id: string | null, applicant?: string) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);

        if (id === null) next.delete('application');
        else next.set('application', id);

        if (id === 'new' && applicant) next.set('applicant', applicant);
        else next.delete('applicant');

        return next;
      },
      { replace: true, preventScrollReset: true },
    );

  return { selected, applicantId, setSelected };
};

const RecordEditorTitle = ({ id }: { id: string }) => {
  const { t } = useTranslation('mto');
  const labels = useRegistrationTypeLabels();
  const record = useQuery(orpc.registrations.get.queryOptions({ input: { id } }));

  const label = Object.entries(labels).find(
    ([type]) => type === record.data?.membershipTypeId,
  )?.[1];

  return (
    <div className="min-w-0 flex-1">
      <Sheet.Title>
        <span className="block truncate">
          {record.data?.displayName || t('application.title', 'Membership application')}
        </span>
      </Sheet.Title>
      {label && <span className="text-xs text-muted-foreground">{label}</span>}
    </div>
  );
};

const RecordEditorHeader = ({ id, request }: { id: string; request: RegistrationDismiss }) => {
  const { t } = useTranslation('mto');
  const navigate = useNavigate();
  const target = `/mto/registrations/${encodeURIComponent(id)}`;

  return (
    <>
      <RecordEditorTitle id={id} />
      <div className="max-sm:order-last max-sm:basis-full">
        <RegistrationHeaderActions contentId={id} contentType={APPLICATION_TYPE} />
      </div>
      <Button
        render={
          <Link
            to={target}
            onClick={(event) => {
              if (
                event.button !== 0 ||
                event.metaKey ||
                event.altKey ||
                event.ctrlKey ||
                event.shiftKey
              )
                return;

              event.preventDefault();
              request(() => void navigate(target));
            }}
          />
        }
        size="icon"
        variant="ghost"
        aria-label={t('application.open-full-record', 'Open full record')}
      >
        <IconMaximize />
      </Button>
    </>
  );
};

export const RegistrationEditor = ({
  contactType,
  membershipTypeId,
}: {
  contactType?: ContactType;
  membershipTypeId?: RegistrationMembershipTypeId;
}) => {
  const { t } = useTranslation('mto');
  const labels = useRegistrationTypeLabels();
  const { selected, applicantId, setSelected } = useRegistrationEditor();
  const guard = useRef<RegistrationDismiss>(null);
  const close = () => setSelected(null);

  const register = useCallback((request: RegistrationDismiss) => {
    guard.current = request;

    return () => {
      if (guard.current === request) guard.current = null;
    };
  }, []);

  if (!selected) return null;

  const draft = selected === 'new';

  const request: RegistrationDismiss = (action) => {
    if (guard.current) guard.current(action);
    else action();
  };

  return (
    <RegistrationDismissScope value={register}>
      <Sheet
        open
        onOpenChange={(open, event) => {
          if (open) return;

          event.cancel();
          request(close);
        }}
      >
        <Sheet.View className="right-0 min-h-0 max-sm:inset-y-0 max-sm:left-0 sm:w-full xl:right-2 xl:w-3/4">
          <Sheet.Header>
            {draft ? (
              <Sheet.Title>
                {membershipTypeId
                  ? labels[membershipTypeId]
                  : t('application.add-registration', 'Add registration')}
              </Sheet.Title>
            ) : (
              <RecordEditorHeader id={selected} request={request} />
            )}
            <Sheet.Close />
          </Sheet.Header>
          <Suspense fallback={<Spinner />}>
            {draft ? (
              <RegistrationNew
                key={applicantId ?? 'new'}
                defaults={{
                  contactType,
                  membershipTypeId,
                  applicantId: contactType ? applicantId : null,
                }}
                onCreated={setSelected}
                onCancel={close}
              />
            ) : (
              <RegistrationDetail key={selected} contentId={selected} onDismiss={close} />
            )}
          </Suspense>
        </Sheet.View>
      </Sheet>
    </RegistrationDismissScope>
  );
};
