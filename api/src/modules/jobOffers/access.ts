import type { PluginCall, PluginMember } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import { arrayContains, inArray, sql } from 'drizzle-orm';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { managedBranches } from '#/modules/branches/managers.ts';
import { branches } from '#/modules/branches/schema.ts';
import { jobOffers } from './schema.ts';

export const readPermissions = [PERMISSIONS.jobOffers.view, PERMISSIONS.jobOffers.branchManage];

export const writePermissions = [PERMISSIONS.jobOffers.manage, PERMISSIONS.jobOffers.branchManage];

export const jobOfferReadScope = (tx: Tx, member: PluginMember | PluginCall) => {
  if (member.can(PERMISSIONS.jobOffers.view)) return undefined;

  if ('plugin' in member) return sql`false`;

  return inArray(
    jobOffers.branchId,
    tx
      .select({ id: branches.id })
      .from(branches)
      .where(arrayContains(branches.managerUserIds, [member.userId])),
  );
};

export const jobOfferWriteBranches = async (tx: Tx, member: PluginMember | PluginCall) => {
  if (member.can(PERMISSIONS.jobOffers.manage)) return null;

  if ('plugin' in member) return [];

  return (await managedBranches(tx, member.userId).for('share')).map(({ id }) => id);
};

export const jobOfferWriteScope = (branchIds: string[] | null) =>
  branchIds === null
    ? undefined
    : branchIds.length
      ? inArray(jobOffers.branchId, branchIds)
      : sql`false`;

export const branchForJobOffer = (branchIds: string[] | null, requested: string | null) => {
  const branchId = requested ?? (branchIds?.length === 1 ? (branchIds[0] ?? null) : null);

  if (branchIds !== null && (branchId === null || !branchIds.includes(branchId)))
    throw new ORPCError('FORBIDDEN', { message: 'Choose a branch association you manage' });

  return branchId;
};

export const jobOfferAccess = async (tx: Tx, member: PluginMember | PluginCall) => {
  const canManageAll = member.can(PERMISSIONS.jobOffers.manage);

  const choices = canManageAll
    ? await tx
        .select({ id: branches.id, name: branches.name })
        .from(branches)
        .orderBy(branches.name, branches.id)
    : 'plugin' in member
      ? []
      : (await managedBranches(tx, member.userId)).toSorted((a, b) => a.name.localeCompare(b.name));

  return {
    canManage: member.canChange() && (canManageAll || choices.length > 0),
    canManageAll,
    branches: choices,
  };
};
