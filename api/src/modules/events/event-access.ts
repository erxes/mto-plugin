import type { PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { and, arrayContains, eq, inArray, sql } from 'drizzle-orm';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { managedBranches as assignments } from '#/modules/branches/managers.ts';
import { branches } from '#/modules/branches/schema.ts';
import { events } from './schema.ts';

export const readPermissions = [PERMISSIONS.events.view, PERMISSIONS.events.branchManage];

export const writePermissions = [PERMISSIONS.events.manage, PERMISSIONS.events.branchManage];

export const eventReadScope = (tx: Tx, member: PluginMember) => {
  if (member.can(PERMISSIONS.events.view)) return undefined;

  if ('plugin' in member) return sql`false`;

  return inArray(
    events.branchAssociationId,
    tx
      .select({ id: branches.id })
      .from(branches)
      .where(arrayContains(branches.managerUserIds, [member.userId])),
  );
};

export const eventAccess = async (tx: Tx, member: PluginMember) => {
  const canManageAll = member.can(PERMISSIONS.events.manage);
  const canViewAll = member.can(PERMISSIONS.events.view);

  const managedBranches =
    !('plugin' in member) &&
    member.can(PERMISSIONS.events.branchManage) &&
    (!canManageAll || !canViewAll)
      ? await assignments(tx, member.userId)
      : [];

  const canManage = member.canChange() && (canManageAll || managedBranches.length > 0);

  const audienceBranches = !canManage
    ? []
    : canManageAll
      ? await tx
          .select({ id: branches.id, name: branches.name })
          .from(branches)
          .orderBy(branches.name, branches.id)
      : managedBranches.toSorted((a, b) => a.name.localeCompare(b.name));

  return {
    canManage,
    canManageAll,
    canReview: member.canChange() && member.can(PERMISSIONS.events.review),
    canViewAll,
    managedBranches,
    audienceBranches,
  };
};

export const eventWriteBranches = async (tx: Tx, member: PluginMember) => {
  if (member.can(PERMISSIONS.events.manage)) return null;

  return (await assignments(tx, member.userId).for('share')).map(({ id }) => id);
};

export const eventWriteScope = (branchIds: string[] | null) =>
  branchIds === null
    ? undefined
    : branchIds.length
      ? and(inArray(events.branchAssociationId, branchIds), eq(events.visibility, 'branch_members'))
      : sql`false`;

export const assertManagedAudience = (
  branchIds: string[] | null,
  visibility: (typeof events.visibility.enumValues)[number],
  audienceBranchIds: string[],
) => {
  if (branchIds === null) return;

  if (visibility !== 'branch_members')
    throw new ORPCError('FORBIDDEN', {
      message: 'Branch association managers can only create branch members events',
    });

  if (audienceBranchIds.some((id) => !branchIds.includes(id)))
    throw new ORPCError('FORBIDDEN', {
      message: 'Show the event only to branch associations you manage',
    });
};

export const assertManagedBranch = (branchIds: string[] | null, branchId: string | null) => {
  if (branchIds !== null && (branchId === null || !branchIds.includes(branchId)))
    throw new ORPCError('FORBIDDEN', { message: 'Choose a branch association you manage' });

  return branchId;
};

export const branchForNewEvent = (branchIds: string[] | null, requested: string | null) =>
  assertManagedBranch(
    branchIds,
    requested ?? (branchIds?.length === 1 ? (branchIds[0] ?? null) : null),
  );
