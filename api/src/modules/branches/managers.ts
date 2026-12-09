import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { arrayContains, eq, sql } from 'drizzle-orm';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { reads, writes } from '#/orpc.ts';
import { branches } from './schema.ts';

export const managedBranches = (tx: Tx, userId: string) =>
  tx
    .select({ id: branches.id, name: branches.name })
    .from(branches)
    .where(arrayContains(branches.managerUserIds, [userId]))
    .orderBy(branches.id);

/** Who may read branches: staff with `branch.view` see all, branch managers their own. */
export const branchReadPermissions = [PERMISSIONS.branches.view, PERMISSIONS.branchStatistics.view];

/** A branch manager without `branch.view` reads only the branches they manage. */
export const branchReadScope = (member: PluginMember) =>
  member.can(PERMISSIONS.branches.view)
    ? undefined
    : arrayContains(branches.managerUserIds, [member.userId]);

/** Who may change a branch: staff with `branch.manage` any, branch managers their own. */
export const branchWritePermissions = [PERMISSIONS.branches.manage, PERMISSIONS.branches.manageOwn];

const STAFF_ONLY_FIELDS = [
  'name',
  'category',
  'rights',
  'managerUserIds',
  'allowedMembershipTypeIds',
] as const;

/**
 * A branch manager without `branch.manage` changes only the branches they manage, and only their
 * contacts and website profile.
 */
export const branchWriteScope = (
  member: PluginMember,
  fields: Partial<Record<(typeof STAFF_ONLY_FIELDS)[number], unknown>>,
) => {
  if (member.can(PERMISSIONS.branches.manage)) return undefined;

  if (STAFF_ONLY_FIELDS.some((key) => fields[key] !== undefined))
    throw new ORPCError('FORBIDDEN', {
      message: 'Branch managers change only the contacts and the website profile',
    });

  return arrayContains(branches.managerUserIds, [member.userId]);
};

const BranchManagers = createSelectSchema(branches).pick({
  id: true,
  name: true,
  managerUserIds: true,
});

const ManagerChange = z.strictObject({
  id: z.string().trim().min(1),
  userId: z.string().trim().min(1).max(200),
});

const managerColumns = {
  id: branches.id,
  name: branches.name,
  managerUserIds: branches.managerUserIds,
};

const managers = reads([PERMISSIONS.branches.view, PERMISSIONS.settings.view])
  .route({ method: 'GET' })
  .input(z.object({}))
  .output(z.array(BranchManagers))
  .handler(({ context: { tx } }) =>
    tx.select(managerColumns).from(branches).orderBy(branches.name, branches.id),
  );

const changeManagers = (change: 'added' | 'removed') =>
  writes([PERMISSIONS.branches.manage, PERMISSIONS.settings.manage])
    .input(ManagerChange)
    .output(BranchManagers)
    .handler(async ({ input, context: { tx, member } }) => {
      const managerUserIds =
        change === 'added'
          ? sql`array(select distinct unnest(array_append(${branches.managerUserIds}, ${input.userId}::text)) order by 1)`
          : sql`array_remove(${branches.managerUserIds}, ${input.userId}::text)`;

      const [branch] = await tx
        .update(branches)
        .set({ managerUserIds })
        .where(eq(branches.id, input.id))
        .returning(managerColumns);

      if (!branch) throw new ORPCError('NOT_FOUND', { message: 'No such branch' });

      await recordActivity(tx, member.userId, {
        record: 'branch',
        recordId: branch.id,
        name: branch.name,
        action: 'updated',
      });

      return branch;
    });

export const branchManagerProcedures = {
  managers,
  addManager: changeManagers('added'),
  removeManager: changeManagers('removed'),
};
