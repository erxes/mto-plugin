import { orpc as core, memberQueries } from '@erxes/core-contract/client';
import { IconMail, IconUserPlus } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import type { InferClientOutputs } from '@orpc/client';
import type { Client } from '@mto/api';
import {
  Badge,
  Button,
  Input,
  Label,
  type Member,
  memberName,
  PageContainer,
  ScrollArea,
  Spinner,
  useMembersById,
} from 'erxes-ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BRANCH_MANAGERS_PATH, SETTINGS_PATH } from '@/settings/forms/constants.ts';
import { ContentPageHeader } from '~/components/ContentPageHeader.tsx';
import { useMtoCan } from '~/hooks/useMtoCan.ts';
import { orpc } from '~/orpc.ts';
import { useInviteBranchManager, useRemoveBranchManager } from './useBranchManagers.ts';

type BranchManagers = InferClientOutputs<Client>['branches']['managers'][number];

const InviteForm = ({ branchId, onClose }: { branchId: string; onClose: () => void }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'settings.branch-managers' });
  const id = useId();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const invite = useInviteBranchManager(onClose);

  return (
    <form
      className="grid gap-3 rounded-md border p-3 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        invite.mutate({ branchId, email: email.trim(), fullName: fullName.trim() });
      }}
    >
      <div className="grid gap-1">
        <Label htmlFor={`${id}-email`}>{t('email', 'Email')}</Label>
        <Input
          id={`${id}-email`}
          type="email"
          required
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor={`${id}-name`}>{t('name', 'Name (optional)')}</Label>
        <Input
          id={`${id}-name`}
          maxLength={200}
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
        />
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" disabled={invite.isPending}>
          <IconMail />
          {t('send', 'Send invitation')}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>
          {t('cancel', 'Cancel')}
        </Button>
      </div>
    </form>
  );
};

const ManagerBadge = ({ member, onRemove }: { member?: Member; onRemove?: () => void }) => {
  const { t } = useTranslation('mto', { keyPrefix: 'settings.branch-managers' });

  return (
    <Badge variant="secondary" size="lg" onClose={onRemove}>
      <span className="truncate">
        {member ? memberName(member) : t('unknown', 'Unknown member')}
        {member?.email && member.fullName && ` · ${member.email}`}
        {member?.status === 'invited' && ` · ${t('invitation-sent', 'Invitation sent')}`}
      </span>
    </Badge>
  );
};

const BranchRow = ({
  branch,
  members,
  canManage,
  canInvite,
}: {
  branch: BranchManagers;
  members: Map<string, Member>;
  canManage: boolean;
  canInvite: boolean;
}) => {
  const { t } = useTranslation('mto', { keyPrefix: 'settings.branch-managers' });
  const [inviting, setInviting] = useState(false);
  const remove = useRemoveBranchManager();

  return (
    <li className="flex flex-col gap-2 px-3 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{branch.name}</p>
        {canManage && canInvite && !inviting && (
          <Button type="button" variant="secondary" size="sm" onClick={() => setInviting(true)}>
            <IconUserPlus />
            {t('invite', 'Invite manager')}
          </Button>
        )}
      </div>
      {branch.managerUserIds.length ? (
        <div className="flex flex-wrap gap-2">
          {branch.managerUserIds.map((userId) => {
            const member = members.get(userId);

            return (
              <ManagerBadge
                key={userId}
                member={member}
                onRemove={
                  canManage
                    ? () => remove(branch, userId, member ? memberName(member) : userId)
                    : undefined
                }
              />
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t('none', 'No manager yet')}</p>
      )}
      {inviting && <InviteForm branchId={branch.id} onClose={() => setInviting(false)} />}
    </li>
  );
};

export const BranchManagersSettings = () => {
  const { t } = useTranslation('mto');
  const can = useMtoCan();
  const identity = useQuery(core.auth.me.queryOptions({ staleTime: 60_000, retry: false }));
  const branches = useQuery(orpc.branches.managers.queryOptions({ input: {} }));

  const members = useMembersById(
    (branches.data ?? []).flatMap(({ managerUserIds }) => managerUserIds),
    memberQueries,
  );

  const canManage = can('branch.manage') || can('settings.manage');
  const canInvite = Boolean(identity.data?.permissions.includes('team.invite'));

  return (
    <PageContainer>
      <ContentPageHeader
        items={[
          { label: t('settings.title', 'Settings'), to: SETTINGS_PATH },
          {
            label: t('settings.branch-managers.title', 'Branch managers'),
            to: BRANCH_MANAGERS_PATH,
          },
        ]}
      />
      <ScrollArea fitWidth className="min-h-0 flex-1">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-6">
          <section className="space-y-4 rounded-lg border bg-background p-5">
            <div className="space-y-1">
              <h2 className="text-base font-semibold">
                {t('settings.branch-managers.title', 'Branch managers')}
              </h2>
              <p className="text-sm text-muted-foreground">
                {t(
                  'settings.branch-managers.description',
                  'Invite the manager of each branch association. They join erxes by email and see only their branch statistics and private events.',
                )}
              </p>
            </div>
            {canManage && identity.data && !canInvite && (
              <p role="alert" className="text-sm text-destructive">
                {t(
                  'settings.branch-managers.no-invite',
                  'Inviting needs the “Invite team members” permission in erxes. Ask an owner or an admin.',
                )}
              </p>
            )}
            {branches.isPending && <Spinner />}
            {branches.isError && (
              <p role="alert" className="text-sm text-destructive">
                {branches.error.message}
              </p>
            )}
            {branches.data?.length === 0 && (
              <p className="text-sm text-muted-foreground">
                {t('settings.branch-managers.no-branches', 'No branch associations yet')}
              </p>
            )}
            {!!branches.data?.length && (
              <ul className="divide-y rounded-md border">
                {branches.data.map((branch) => (
                  <BranchRow
                    key={branch.id}
                    branch={branch}
                    members={members}
                    canManage={canManage}
                    canInvite={canInvite}
                  />
                ))}
              </ul>
            )}
          </section>
        </div>
      </ScrollArea>
    </PageContainer>
  );
};
