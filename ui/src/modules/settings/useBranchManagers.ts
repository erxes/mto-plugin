import { orpc as core, isApiError, messageOf } from '@erxes/core-contract/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast, useConfirm } from 'erxes-ui';
import { useTranslation } from 'react-i18next';
import { orpc, PLUGIN } from '~/orpc.ts';

const BRANCH_MANAGER_SET = 'branch_manager';

const branchManagerRole = async (missingSet: string) => {
  const [sets, roles] = await Promise.all([
    core.roles.permissionSets.call(),
    core.roles.list.call(),
  ]);

  const set = sets.data.find(({ source, key }) => source === PLUGIN && key === BRANCH_MANAGER_SET);

  if (!set) throw new Error(missingSet);

  const holdsSet = (permissions: string[]) =>
    set.permissions.every((action) => permissions.includes(action));

  const custom = roles.data.filter(({ builtin }) => !builtin);

  const exact = custom.find(
    ({ permissions }) => permissions.length === set.permissions.length && holdsSet(permissions),
  );

  if (exact) return exact.key;

  const named = custom.find(({ name }) => name === set.label);

  if (named) {
    const updated = await core.roles.update.call({
      key: named.key,
      permissions: [...new Set([...named.permissions, ...set.permissions])],
    });

    return updated.key;
  }

  const created = await core.roles.create.call({
    name: set.label,
    description: set.description,
    permissions: set.permissions,
  });

  return created.key;
};

const teamMemberByEmail = async (email: string) => {
  const { data } = await core.users.list.call({ search: email, limit: 20 });

  return data.find((user) => user.email?.toLowerCase() === email.toLowerCase());
};

export const useInviteBranchManager = (onInvited: () => void) => {
  const { t } = useTranslation('mto', { keyPrefix: 'settings.branch-managers' });
  const queryClient = useQueryClient();

  const roleOf = () =>
    branchManagerRole(
      t('no-role', 'Install the MTO plugin again: its branch manager set is missing.'),
    ).catch((error: unknown) => {
      if (isApiError(error, 'NOT_ALLOWED')) {
        throw new Error(
          t(
            'role-not-allowed',
            'Setting up the MTO Branch Association Manager role needs the “Create and edit roles” permission. Ask an owner or an admin.',
          ),
        );
      }

      throw error;
    });

  const invite = async ({ email, fullName }: { email: string; fullName: string }) => {
    const role = await roleOf();

    try {
      return {
        user: await core.users.invite.call({ email, fullName: fullName || undefined, role }),
        existing: false,
      };
    } catch (error) {
      const user = isApiError(error, 'TAKEN') ? await teamMemberByEmail(email) : undefined;

      if (!user) throw error;

      return { user, existing: true };
    }
  };

  return useMutation({
    mutationFn: async (input: { branchId: string; email: string; fullName: string }) => {
      const invited = await invite(input);

      await orpc.branches.addManager.call({ id: input.branchId, userId: invited.user.id });

      return invited;
    },
    onSuccess: async ({ existing }) => {
      toast({
        variant: 'success',
        title: existing
          ? t('added-existing', 'Already on the team: added as manager. Their role is unchanged.')
          : t('invited', 'Invitation sent'),
      });
      onInvited();

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: orpc.branches.key() }),
        queryClient.invalidateQueries({ queryKey: core.users.key() }),
      ]);
    },
    onError: (error) =>
      toast({
        variant: 'destructive',
        title: t('invite-failed', 'Could not invite the manager'),
        description: messageOf(error),
      }),
  });
};

export const useRemoveBranchManager = () => {
  const { t } = useTranslation('mto', { keyPrefix: 'settings.branch-managers' });
  const { confirm } = useConfirm();
  const queryClient = useQueryClient();

  const remove = useMutation(
    orpc.branches.removeManager.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.branches.key() }),
      onError: (error) =>
        toast({
          variant: 'destructive',
          title: t('remove-failed', 'Could not remove the manager'),
          description: error.message,
        }),
    }),
  );

  return (branch: { id: string; name: string }, userId: string, name: string) =>
    void confirm({
      message: t('remove-confirm', 'Remove {{name}} as a manager of {{branch}}?', {
        name,
        branch: branch.name,
      }),
      options: { variants: { ok: 'destructive' } },
    }).then(() => remove.mutate({ id: branch.id, userId }));
};
