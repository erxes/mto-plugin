import type { RecordAccessCheck } from '@erxes/core-contract';
import { PLUGIN } from '#/config.ts';
import { core } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { managedBranches } from '#/modules/branches/managers.ts';

/**
 * Core's question for a branch's Activity tab: may this member see it? Owners and admins see
 * every branch, a branch manager the branches they manage, and staff who manage none every one.
 */
export const timelineAccess = async (check: RecordAccessCheck) => {
  if (check.type !== `${PLUGIN}.branch`) return false;

  const user = await core.forOrg(check.orgId).users.get({ id: check.userId });

  if (user.role === 'owner' || user.role === 'admin') return true;

  return withOrg(check.orgId, async (tx) => {
    const managed = await managedBranches(tx, check.userId);

    return managed.length === 0 || managed.some(({ id }) => id === check.id);
  });
};
