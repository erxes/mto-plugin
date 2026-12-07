import type { PluginMember } from '@erxes/plugin-sdk';
import { createRouterClient } from '@orpc/server';
import { and, eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import {
  branches,
  categories,
  eventBranches,
  eventCollaborations,
  websiteRegistrations,
} from '#/db/schema.ts';
import { router } from '#/router.ts';

const ORG = 'org-branch-events';

const client = (userId: string, permissions: string[]) =>
  createRouterClient(router, {
    context: {
      member: {
        userId,
        orgId: ORG,
        role: 'member',
        permissions,
        can: (action: string) => permissions.includes(action),
        tier: null,
        access: 'full',
        canChange: () => true,
        saas: false,
        bundles: [],
      } satisfies PluginMember,
    },
  });

const BRANCH_MANAGER = [PERMISSIONS.events.branchManage, PERMISSIONS.branchStatistics.view];

const staff = client('staff-1', [
  PERMISSIONS.events.view,
  PERMISSIONS.events.manage,
  PERMISSIONS.events.review,
  PERMISSIONS.branches.manage,
]);

const managerA = client('manager-a', BRANCH_MANAGER);
const managerB = client('manager-b', BRANCH_MANAGER);

const details = {
  titleEn: 'Branch meeting',
  titleMn: 'Салбарын уулзалт',
  startDate: new Date('2026-06-01T02:00:00Z'),
  endDate: new Date('2026-06-01T04:00:00Z'),
  categoryIds: ['category-1'],
};

beforeAll(async () => {
  await withOrg(ORG, async (tx) => {
    await tx.insert(branches).values([
      { id: 'branch-a', orgId: ORG, name: 'Branch A', category: 'market', rights: 'full' },
      { id: 'branch-b', orgId: ORG, name: 'Branch B', category: 'market', rights: 'full' },
    ]);
    await tx
      .insert(categories)
      .values({ id: 'category-1', orgId: ORG, nameEn: 'Meetings', nameMn: 'Уулзалт' });
    await tx.insert(websiteRegistrations).values(
      ['member-a', 'member-b'].map((id) => ({
        id,
        orgId: ORG,
        contactType: 'company' as const,
        membershipTypeId: 'tour_operator' as const,
        companyName: id,
        status: 'submitted' as const,
        branchIds: [id === 'member-a' ? 'branch-a' : 'branch-b'],
      })),
    );
  });

  await staff.branches.addManager({ id: 'branch-a', userId: 'manager-a' });
  await staff.branches.addManager({ id: 'branch-b', userId: 'manager-b' });
});

describe('private events of a branch manager', () => {
  it('offers only the managed branches as the audience', async () => {
    const access = await managerA.events.access({});

    expect(access.canManage).toBe(true);
    expect(access.audienceBranches).toEqual([{ id: 'branch-a', name: 'Branch A' }]);
  });

  it('creates a branch members event for the managed branch', async () => {
    const event = await managerA.events.create({
      ...details,
      visibility: 'branch_members',
      branchIds: ['branch-a'],
    });

    expect(event).toMatchObject({
      branchAssociationId: 'branch-a',
      visibility: 'branch_members',
      status: 'pending',
      privateBranches: [{ id: 'branch-a', name: 'Branch A', collaborating: false }],
    });
  });

  it('refuses a public event', async () => {
    await expect(managerA.events.create({ ...details, visibility: 'public' })).rejects.toThrow(
      'only create branch members events',
    );
  });

  it('refuses showing the event to another branch', async () => {
    await expect(
      managerA.events.create({
        ...details,
        visibility: 'branch_members',
        branchIds: ['branch-a', 'branch-b'],
      }),
    ).rejects.toThrow('branch associations you manage');
  });

  it('refuses an event owned by another branch', async () => {
    await expect(
      managerA.events.create({
        ...details,
        visibility: 'branch_members',
        branchAssociationId: 'branch-b',
        branchIds: ['branch-a'],
      }),
    ).rejects.toThrow('branch association you manage');
  });

  it('keeps another branch manager away from the event', async () => {
    const event = await managerA.events.create({
      ...details,
      titleEn: 'Only for A',
      visibility: 'branch_members',
      branchIds: ['branch-a'],
    });

    await expect(managerB.events.get({ id: event.id })).rejects.toThrow('Event not found');
    await expect(managerB.events.update({ id: event.id, titleEn: 'Taken' })).rejects.toThrow(
      'Event not found',
    );
    await expect(managerB.events.remove({ id: event.id })).rejects.toThrow('Event not found');
  });

  it('stops a manager making their private event public', async () => {
    const event = await managerA.events.create({
      ...details,
      titleEn: 'Stays private',
      visibility: 'branch_members',
      branchIds: ['branch-a'],
    });

    await expect(managerA.events.update({ id: event.id, visibility: 'public' })).rejects.toThrow(
      'only create branch members events',
    );
  });
});

describe('event statistics of a branch', () => {
  it('counts the collaborating members of the managed branch only', async () => {
    const event = await managerA.events.create({
      ...details,
      titleEn: 'Collaboration',
      visibility: 'branch_members',
      branchIds: ['branch-a'],
    });

    const shared = await staff.events.create({
      ...details,
      titleEn: 'Shared',
      visibility: 'branch_members',
      branchAssociationId: 'branch-b',
      branchIds: ['branch-a', 'branch-b'],
    });

    await withOrg(ORG, async (tx) => {
      await tx.insert(eventCollaborations).values([
        { orgId: ORG, eventId: event.id, registrationId: 'member-a' },
        { orgId: ORG, eventId: shared.id, registrationId: 'member-a' },
        { orgId: ORG, eventId: shared.id, registrationId: 'member-b' },
      ]);
      await tx
        .update(eventBranches)
        .set({ collaboratingAt: new Date() })
        .where(and(eq(eventBranches.eventId, event.id), eq(eventBranches.branchId, 'branch-a')));
    });

    const own = await managerA.events.branchSummary({ year: 2026 });
    const row = own.events.find(({ id }) => id === event.id);

    expect(own.events.every(({ branchAssociationId }) => branchAssociationId === 'branch-a')).toBe(
      true,
    );
    expect(row).toMatchObject({
      audienceBranches: 1,
      collaboratingBranches: 1,
      collaboratingMembers: 1,
    });

    const other = await managerB.events.branchSummary({ year: 2026 });

    expect(other.events.map(({ id }) => id)).toEqual([shared.id]);
    expect(other.events[0]).toMatchObject({ audienceBranches: 1, collaboratingMembers: 1 });

    const all = await staff.events.branchSummary({ year: 2026, branchId: 'branch-b' });

    expect(all.events[0]).toMatchObject({ audienceBranches: 2, collaboratingMembers: 2 });
  });

  it('shows nothing for another year', async () => {
    expect((await managerA.events.branchSummary({ year: 2025 })).events).toEqual([]);
  });

  it('needs an event permission', async () => {
    await expect(
      client('staff-2', [PERMISSIONS.branchStatistics.view]).events.branchSummary({}),
    ).rejects.toThrow('mto.event.branch_manage');
  });
});
