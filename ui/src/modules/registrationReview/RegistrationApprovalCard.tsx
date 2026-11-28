import { memberQueries } from '@erxes/core-contract/client';
import { type Icon, IconBriefcase, IconCheck, IconShieldCheck, IconX } from '@tabler/icons-react';
import { Badge, Button, cn, InfoCard, MemberInline, useFormat, useMembersById } from 'erxes-ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { orpc } from '~/orpc.ts';
import { DecisionForm, useReviewMutation } from './ReviewActions.tsx';
import type { Application } from './types.ts';

type Stage = 'admin' | 'ceo';

type StepState = 'approved' | 'rejected' | 'current' | 'upcoming';

const stages: Stage[] = ['admin', 'ceo'];

const stageIcons = { admin: IconShieldCheck, ceo: IconBriefcase } satisfies Record<Stage, Icon>;

const markerIcons: Partial<Record<StepState, Icon>> = { approved: IconCheck, rejected: IconX };

const markerClasses = {
  approved: 'bg-success text-primary-foreground',
  rejected: 'bg-destructive text-destructive-foreground',
  current: 'bg-primary text-primary-foreground',
  upcoming: 'bg-muted text-muted-foreground',
} satisfies Record<StepState, string>;

const boxClasses = {
  approved: 'border-success/40 bg-success/5',
  rejected: 'border-destructive/40 bg-destructive/5',
  current: 'border-primary bg-primary/5 shadow-sm',
  upcoming: 'border-dashed',
} satisfies Record<StepState, string>;

const stateVariants = {
  approved: 'success',
  rejected: 'destructive',
  current: 'warning',
} as const;

export const registrationApprovalStage = ({ staffStatus, status }: Application): Stage | null => {
  if (staffStatus !== 'pending') return null;

  if (status === 'admin_pending') return 'admin';

  return status === 'ceo_pending' ? 'ceo' : null;
};

const useApprovalLabels = () => {
  const { t } = useTranslation('mto');

  return {
    admin: {
      title: t('application.approval.admin', 'Admin'),
      description: t(
        'application.approval.admin-description',
        'Reviews the registration and sends it to the chief executive',
      ),
      upcoming: t('application.approval.admin-upcoming', 'Not reviewed'),
    },
    ceo: {
      title: t('application.approval.ceo', 'Chief executive'),
      description: t(
        'application.approval.ceo-description',
        'Gives the registration final confirmation',
      ),
      upcoming: t('application.approval.ceo-upcoming', 'After admin approval'),
    },
    approved: t('application.approval.approved', 'Approved'),
    rejected: t('application.approval.rejected', 'Rejected'),
    current: t('application.approval.waiting', 'Waiting'),
  };
};

const ApprovalMarker = ({
  stage,
  state,
  last,
}: {
  stage: Stage;
  state: StepState;
  last: boolean;
}) => {
  const MarkerIcon = markerIcons[state] ?? stageIcons[stage];

  return (
    <div className="flex flex-col items-center">
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-full',
          markerClasses[state],
        )}
      >
        <MarkerIcon className="size-4" aria-hidden="true" />
      </span>
      {!last && (
        <span
          className={cn(
            'my-1 w-0.5 flex-1 rounded-full',
            state === 'approved' ? 'bg-success' : 'bg-border',
          )}
        />
      )}
    </div>
  );
};

const ApprovalStep = ({
  stage,
  state,
  last,
  memberId,
  at,
  reason,
  children,
}: {
  stage: Stage;
  state: StepState;
  last: boolean;
  memberId?: string;
  at: Date | null;
  reason: string | null;
  children?: ReactNode;
}) => {
  const { t } = useTranslation('mto');
  const { date } = useFormat();
  const labels = useApprovalLabels();
  const StageIcon = stageIcons[stage];

  return (
    <li className="flex gap-3">
      <ApprovalMarker stage={stage} state={state} last={last} />
      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col gap-2 rounded-lg border p-3',
          boxClasses[state],
          !last && 'mb-3',
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">
              {t('application.approval.step', 'Step {{number}}', {
                number: stages.indexOf(stage) + 1,
              })}
            </span>
            <span className="flex items-center gap-1.5 font-semibold">
              <StageIcon className="size-4 text-muted-foreground" aria-hidden="true" />
              {labels[stage].title}
            </span>
            <span className="text-xs text-muted-foreground">{labels[stage].description}</span>
          </div>
          {state === 'upcoming' ? (
            <span className="shrink-0 text-xs text-muted-foreground">{labels[stage].upcoming}</span>
          ) : (
            <Badge variant={stateVariants[state]} className="shrink-0">
              {labels[state]}
            </Badge>
          )}
        </div>
        {(memberId !== undefined || at) && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {memberId && <MemberInline memberId={memberId} members={memberQueries} size="xs" />}
            {at && <span>{date(at, 'yyyy-MM-dd HH:mm')}</span>}
          </div>
        )}
        {reason && (
          <p className="text-sm break-words">
            <span className="text-muted-foreground">
              {t('application.approval.reason', 'Reason:')}{' '}
            </span>
            {reason}
          </p>
        )}
        {children}
      </div>
    </li>
  );
};

export const RegistrationApprovalCard = ({
  application,
  canManage,
  isCeo,
}: {
  application: Application;
  canManage: boolean;
  isCeo: boolean;
}) => {
  const { t } = useTranslation('mto');
  const change = useReviewMutation();
  const { id, rejectedAt, rejectedBy, rejectionReason } = application;
  const current = registrationApprovalStage(application);
  const rejectedStage = rejectedAt && (application.adminApprovedAt ? 'ceo' : 'admin');

  const decisions = {
    admin: { by: application.adminApprovedBy, at: application.adminApprovedAt },
    ceo: { by: application.ceoApprovedBy, at: application.ceoApprovedAt },
  } satisfies Record<Stage, { by: string | null; at: Date | null }>;

  const members = useMembersById([decisions.admin.by, decisions.ceo.by, rejectedBy], memberQueries);

  const stepState = (stage: Stage): StepState => {
    if (decisions[stage].at) return 'approved';

    if (rejectedStage === stage) return 'rejected';

    return current === stage ? 'current' : 'upcoming';
  };

  return (
    <InfoCard title={t('application.approval.title', 'Approval')}>
      <InfoCard.Content>
        <ol className="flex flex-col">
          {stages.map((stage, index) => {
            const state = stepState(stage);

            const { by, at } =
              state === 'rejected' ? { by: rejectedBy, at: rejectedAt } : decisions[stage];

            return (
              <ApprovalStep
                key={stage}
                stage={stage}
                state={state}
                last={index === stages.length - 1}
                memberId={by && members.has(by) ? by : undefined}
                at={at}
                reason={state === 'rejected' ? rejectionReason : null}
              >
                {state === 'current' && (
                  <DecisionForm
                    application={application}
                    ceo={stage === 'ceo'}
                    canAct={canManage && (stage === 'admin' || isCeo)}
                    canManage={canManage}
                    change={change}
                  />
                )}
                {state === 'rejected' && canManage && application.status === 'rejected' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-fit"
                    disabled={change.isPending}
                    onClick={() => change.mutate(() => orpc.registrations.reopen.call({ id }))}
                  >
                    {t('application.reopen', 'Reopen')}
                  </Button>
                )}
              </ApprovalStep>
            );
          })}
        </ol>
        {change.error && (
          <p role="alert" className="text-sm text-destructive-text">
            {change.error.message}
          </p>
        )}
      </InfoCard.Content>
    </InfoCard>
  );
};
