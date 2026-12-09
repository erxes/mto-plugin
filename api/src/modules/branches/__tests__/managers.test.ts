import type { PluginMember } from '@erxes/plugin-sdk';
import { createRouterClient } from '@orpc/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { branches, registrationReviews, websiteRegistrations } from '#/db/schema.ts';
import { router } from '#/router.ts';

const ORG = 'org-branch-managers';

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

const BRANCH_MANAGER = [
  PERMISSIONS.events.branchManage,
  PERMISSIONS.branchStatistics.view,
  PERMISSIONS.branches.manageOwn,
];

const settingsManager = client('staff-1', [
  PERMISSIONS.settings.view,
  PERMISSIONS.settings.manage,
  PERMISSIONS.registrations.view,
]);

const managerA = client('manager-a', BRANCH_MANAGER);
const managerAB = client('manager-ab', BRANCH_MANAGER);
const unassigned = client('manager-none', BRANCH_MANAGER);

const member = (id: string, branchId: string, paidAt: string, joiningFee: number) => ({
  application: {
    id,
    orgId: ORG,
    contactType: 'company' as const,
    membershipTypeId: 'tour_operator' as const,
    companyName: id,
    status: 'submitted' as const,
    branchIds: [branchId],
    createdAt: new Date('2025-02-01T00:00:00Z'),
  },
  review: {
    id,
    orgId: ORG,
    adminApprovedAt: new Date('2025-02-02T00:00:00Z'),
    ceoApprovedAt: new Date('2025-02-03T00:00:00Z'),
    joiningFee,
    paymentStatus: 'paid' as const,
    paidAt: new Date(paidAt),
    membershipValidUntil: new Date('2099-12-31T00:00:00Z'),
  },
});

const members = [
  member('member-a', 'branch-a', '2025-03-05T02:00:00Z', 900_000),
  member('member-b', 'branch-b', '2025-04-05T02:00:00Z', 1_200_000),
];

beforeAll(async () => {
  await withOrg(ORG, async (tx) => {
    await tx.insert(branches).values([
      { id: 'branch-a', orgId: ORG, name: 'Branch A', category: 'market', rights: 'full' },
      { id: 'branch-b', orgId: ORG, name: 'Branch B', category: 'market', rights: 'full' },
    ]);
    await tx.insert(websiteRegistrations).values(members.map(({ application }) => application));
    await tx.insert(registrationReviews).values(members.map(({ review }) => review));
  });

  await withOrg('org-other', async (tx) => {
    await tx.insert(branches).values({
      id: 'branch-other',
      orgId: 'org-other',
      name: 'Other branch',
      category: 'market',
      rights: 'full',
    });
  });

  await settingsManager.branches.addManager({ id: 'branch-a', userId: 'manager-a' });
  await settingsManager.branches.addManager({ id: 'branch-a', userId: 'manager-ab' });
  await settingsManager.branches.addManager({ id: 'branch-b', userId: 'manager-ab' });
});

describe('branch managers in settings', () => {
  it('lists every branch with the members who manage it', async () => {
    expect(await settingsManager.branches.managers({})).toEqual([
      { id: 'branch-a', name: 'Branch A', managerUserIds: ['manager-a', 'manager-ab'] },
      { id: 'branch-b', name: 'Branch B', managerUserIds: ['manager-ab'] },
    ]);
  });

  it('adds an invited member once and removes them', async () => {
    await settingsManager.branches.addManager({ id: 'branch-b', userId: 'invited-1' });

    const again = await settingsManager.branches.addManager({
      id: 'branch-b',
      userId: 'invited-1',
    });

    expect(again.managerUserIds).toEqual(['invited-1', 'manager-ab']);

    const removed = await settingsManager.branches.removeManager({
      id: 'branch-b',
      userId: 'invited-1',
    });

    expect(removed.managerUserIds).toEqual(['manager-ab']);
  });

  it('answers NOT_FOUND for a branch of another organisation', async () => {
    await expect(
      client('staff-2', [PERMISSIONS.settings.manage]).branches.addManager({
        id: 'branch-other',
        userId: 'manager-a',
      }),
    ).rejects.toThrow('No such branch');
  });

  it('refuses a branch manager changing who manages a branch', async () => {
    await expect(
      managerA.branches.addManager({ id: 'branch-b', userId: 'manager-a' }),
    ).rejects.toThrow('mto.branch.manage');
    await expect(managerA.branches.managers({})).rejects.toThrow('mto.branch.view');
  });
});

describe('branch statistics', () => {
  it('counts only the members of the branches a manager manages', async () => {
    const report = await managerA.membershipStatistics.report({ year: 2025 });

    expect(report.rows.map(({ month, approvedCount }) => ({ month, approvedCount }))).toEqual([
      { month: 3, approvedCount: 1 },
    ]);
    expect(report.totals.paidAmount).toBe(900_000);

    const summary = await managerA.membershipStatistics.summary({ year: 2025 });

    expect(summary.members).toBe(1);
  });

  it('refuses another branch, whatever the input asks for', async () => {
    await expect(
      managerA.membershipStatistics.report({ year: 2025, branchId: 'branch-b' }),
    ).rejects.toThrow('branch associations you manage');
    await expect(
      managerA.membershipStatistics.branchSummary({ year: 2025, branchId: 'branch-b' }),
    ).rejects.toThrow('branch associations you manage');
  });

  it('lists only the managed branches and their members', async () => {
    const { branches: rows, members: list } = await managerA.membershipStatistics.branchSummary({
      year: 2025,
    });

    expect(rows.map(({ id, members: count }) => ({ id, count }))).toEqual([
      { id: 'branch-a', count: 1 },
    ]);
    expect(list.map(({ id }) => id)).toEqual(['member-a']);
  });

  it('adds up every branch a member manages', async () => {
    const report = await managerAB.membershipStatistics.report({ year: 2025 });

    expect(report.totals.paidAmount).toBe(2_100_000);
  });

  it('shows nothing to a branch manager with no branch', async () => {
    const report = await unassigned.membershipStatistics.report({ year: 2025 });

    expect(report.rows).toEqual([]);
    expect(report.totals.paidAmount).toBe(0);
  });

  it('keeps the whole organisation for registration viewers', async () => {
    const report = await settingsManager.membershipStatistics.report({ year: 2025 });

    expect(report.totals.paidAmount).toBe(2_100_000);
  });

  it('needs a statistics permission', async () => {
    await expect(
      client('staff-3', [PERMISSIONS.events.branchManage]).membershipStatistics.report({
        year: 2025,
      }),
    ).rejects.toThrow('mto.branch_statistics.view');
  });
});

describe('branch associations a manager reads', () => {
  it('lists only the branches the manager manages', async () => {
    const { items, totalCount } = await managerA.branches.list({});

    expect(items.map(({ id }) => id)).toEqual(['branch-a']);
    expect(totalCount).toBe(1);
    expect((await managerAB.branches.list({})).items.map(({ id }) => id).toSorted()).toEqual([
      'branch-a',
      'branch-b',
    ]);
    expect((await unassigned.branches.list({})).items).toEqual([]);
  });

  it('opens a managed branch and answers NOT_FOUND for any other', async () => {
    expect((await managerA.branches.get({ id: 'branch-a' })).name).toBe('Branch A');
    await expect(managerA.branches.get({ id: 'branch-b' })).rejects.toThrow('No such branch');
  });

  it('lets a branch manager change their own branch’s contacts and website profile', async () => {
    const saved = await managerA.branches.update({
      id: 'branch-a',
      leaderName: 'Leader A',
      email: 'a@branch.test',
      websiteProfile: { foundDate: '2020-01-02' },
    });

    expect(saved).toMatchObject({
      name: 'Branch A',
      leaderName: 'Leader A',
      email: 'a@branch.test',
      websiteProfile: { foundDate: '2020-01-02' },
    });
  });

  it('keeps a branch’s name, kind, eligibility and managers and other branches from managers', async () => {
    await expect(managerA.branches.update({ id: 'branch-a', name: 'Renamed' })).rejects.toThrow(
      'only the contacts and the website profile',
    );
    await expect(
      managerA.branches.update({ id: 'branch-a', category: 'province' }),
    ).rejects.toThrow('only the contacts and the website profile');
    await expect(
      managerA.branches.update({ id: 'branch-a', managerUserIds: ['manager-a', 'someone'] }),
    ).rejects.toThrow('only the contacts and the website profile');
    await expect(
      managerA.branches.update({ id: 'branch-b', leaderName: 'Not mine' }),
    ).rejects.toThrow('No such branch');
    await expect(
      client('viewer', [PERMISSIONS.branchStatistics.view]).branches.update({
        id: 'branch-a',
        leaderName: 'No permission',
      }),
    ).rejects.toThrow('mto.branch.manage');
  });
});

const paidIn = async (from: string, to: string) =>
  (await settingsManager.membershipStatistics.report({ from, to })).totals.paidAmount;

describe('membership report filters', () => {
  it('narrows to a branch category, within a manager’s own branches', async () => {
    expect(
      (await settingsManager.membershipStatistics.report({ year: 2025, branchCategory: 'market' }))
        .totals.paidAmount,
    ).toBe(2_100_000);
    expect(
      (
        await settingsManager.membershipStatistics.report({
          year: 2025,
          branchCategory: 'province',
        })
      ).totals.paidAmount,
    ).toBe(0);
    expect(
      (await managerA.membershipStatistics.report({ year: 2025, branchCategory: 'market' })).totals
        .paidAmount,
    ).toBe(900_000);
  });

  it('keeps only new members or only renewals', async () => {
    const renewals = await settingsManager.membershipStatistics.report({
      year: 2025,
      kind: 'renewal',
    });

    expect(renewals.rows.every(({ kind }) => kind === 'renewal')).toBe(true);
    expect(renewals.totals.joinedCount).toBe(0);
    expect(
      (await settingsManager.membershipStatistics.report({ year: 2025, kind: 'new' })).totals
        .joinedCount,
    ).toBe(2);
  });

  it('counts the chosen days, both ends included, in place of the year', async () => {
    expect(await paidIn('2025-02-15', '2025-03-31')).toBe(900_000);
    expect(await paidIn('2025-03-05', '2025-04-05')).toBe(2_100_000);
    expect(await paidIn('2025-03-06', '2025-04-04')).toBe(0);
    expect(await paidIn('2024-12-01', '2025-12-31')).toBe(2_100_000);

    const report = await managerA.membershipStatistics.report({
      from: '2025-02-15',
      to: '2025-03-02',
    });

    expect(report).toMatchObject({ year: 2025, from: '2025-02-15', to: '2025-03-02' });
    expect(report.totals.paidAmount).toBe(0);
  });

  it('counts only registrations in the chosen status', async () => {
    const active = await settingsManager.membershipStatistics.report({
      year: 2025,
      status: 'active',
    });

    expect(active.statuses.every(({ status }) => status === 'active')).toBe(true);
    expect(
      (await settingsManager.membershipStatistics.report({ year: 2025, status: 'suspended' }))
        .totals.paidAmount,
    ).toBe(0);
  });
});
