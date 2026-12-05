import type { PluginMember } from '@erxes/plugin-sdk';
import { createRouterClient } from '@orpc/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { branches, registrationReviews, websiteRegistrations } from '#/db/schema.ts';
import { router } from '#/router.ts';

const ORG = 'org-membership-report';

const staff = (permissions: string[]) =>
  createRouterClient(router, {
    context: {
      member: {
        userId: 'staff-1',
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

const reviewer = staff([PERMISSIONS.registrations.view]);

const endOf2025 = new Date('2025-12-31T15:59:59.999Z');

const application = (
  id: string,
  membershipTypeId: 'tour_operator' | 'travel_agent' | 'tour_guide',
  branchId: string,
  createdAt: string,
  status: 'draft' | 'submitted' = 'submitted',
) => ({
  id,
  orgId: ORG,
  contactType: membershipTypeId === 'tour_guide' ? ('customer' as const) : ('company' as const),
  membershipTypeId,
  companyName: id,
  status,
  branchIds: [branchId],
  createdAt: new Date(createdAt),
});

beforeAll(async () => {
  await withOrg(ORG, async (tx) => {
    await tx.insert(branches).values([
      { id: 'branch-a', orgId: ORG, name: 'Branch A', category: 'market', rights: 'full' },
      { id: 'branch-b', orgId: ORG, name: 'Branch B', category: 'market', rights: 'full' },
    ]);

    await tx
      .insert(websiteRegistrations)
      .values([
        application('joined', 'tour_operator', 'branch-a', '2025-02-10T00:00:00Z'),
        application('renewed', 'tour_operator', 'branch-b', '2023-01-05T00:00:00Z'),
        application('awaiting-admin', 'tour_operator', 'branch-a', '2025-03-20T00:00:00Z'),
        application('awaiting-payment', 'tour_guide', 'branch-b', '2025-03-01T00:00:00Z'),
        application('rejected', 'tour_operator', 'branch-a', '2025-03-02T00:00:00Z'),
        application('held', 'travel_agent', 'branch-b', '2024-01-10T00:00:00Z'),
        application('draft', 'tour_operator', 'branch-a', '2025-03-10T00:00:00Z', 'draft'),
      ]);

    const approved = {
      orgId: ORG,
      adminApprovedAt: new Date('2025-01-01T00:00:00Z'),
      ceoApprovedAt: new Date('2025-01-02T00:00:00Z'),
    };

    await tx.insert(registrationReviews).values([
      {
        ...approved,
        id: 'joined',
        joiningFee: 900_000,
        paymentStatus: 'paid',
        paidAt: new Date('2025-03-05T02:00:00Z'),
        membershipValidUntil: endOf2025,
      },
      {
        ...approved,
        id: 'renewed',
        joiningFee: 1_200_000,
        paymentStatus: 'manual_verified',
        paidAt: new Date('2023-02-01T00:00:00Z'),
        // 01:00 on 1 February in Ulaanbaatar.
        renewedAt: new Date('2025-01-31T17:00:00Z'),
        renewalFee: 1_200_000,
        membershipValidUntil: endOf2025,
      },
      { ...approved, id: 'awaiting-payment', joiningFee: 300_000 },
      {
        id: 'rejected',
        orgId: ORG,
        rejectedAt: new Date('2025-03-15T00:00:00Z'),
        rejectionReason: 'Missing documents',
      },
      {
        ...approved,
        id: 'held',
        joiningFee: 1_200_000,
        paymentStatus: 'paid',
        paidAt: new Date('2024-01-20T00:00:00Z'),
        holdStatus: 'materials_ended',
        updatedAt: new Date('2025-03-25T00:00:00Z'),
      },
    ]);
  });
});

const rowsOf = (report: Awaited<ReturnType<typeof reviewer.membershipStatistics.report>>) =>
  report.rows.map(({ month, membershipTypeId, kind, ...tally }) => ({
    key: `${month} ${membershipTypeId} ${kind}`,
    ...tally,
  }));

const tally = (values: Partial<Record<string, number>>) => ({
  approvedCount: 0,
  approvedAmount: 0,
  pendingCount: 0,
  pendingAmount: 0,
  issueCount: 0,
  ...values,
});

describe('membership report', () => {
  it('splits a year into new and renewal rows by Ulaanbaatar month', async () => {
    const report = await reviewer.membershipStatistics.report({ year: 2025 });

    expect(rowsOf(report)).toEqual([
      { key: '2 tour_operator renewal', ...tally({ approvedCount: 1, approvedAmount: 1_200_000 }) },
      {
        key: '3 tour_operator new',
        ...tally({
          approvedCount: 1,
          approvedAmount: 900_000,
          pendingCount: 1,
          pendingAmount: 1_200_000,
          issueCount: 1,
        }),
      },
      { key: '3 tour_guide new', ...tally({ pendingCount: 1, pendingAmount: 300_000 }) },
      { key: '3 travel_agent renewal', ...tally({ issueCount: 1 }) },
    ]);

    expect(report.totals).toEqual({
      paidAmount: 2_100_000,
      joiningAmount: 900_000,
      joinedCount: 1,
      renewalAmount: 1_200_000,
      renewedCount: 1,
    });
  });

  it('lists rejections with their reason and holds with their status', async () => {
    const { issues } = await reviewer.membershipStatistics.report({ year: 2025 });

    expect(issues.map(({ id, kind, status, reason }) => ({ id, kind, status, reason }))).toEqual([
      { id: 'held', kind: 'renewal', status: 'materials_ended', reason: null },
      { id: 'rejected', kind: 'new', status: 'rejected', reason: 'Missing documents' },
    ]);
  });

  it('narrows rows to one month and keeps the year totals', async () => {
    const report = await reviewer.membershipStatistics.report({ year: 2025, month: 2 });

    expect(rowsOf(report).map(({ key }) => key)).toEqual(['2 tour_operator renewal']);
    expect(report.issues).toEqual([]);
    expect(report.totals.paidAmount).toBe(2_100_000);
  });

  it('counts only the chosen branch', async () => {
    const report = await reviewer.membershipStatistics.report({ year: 2025, branchId: 'branch-a' });

    expect(rowsOf(report)).toEqual([
      {
        key: '3 tour_operator new',
        ...tally({
          approvedCount: 1,
          approvedAmount: 900_000,
          pendingCount: 1,
          pendingAmount: 1_200_000,
          issueCount: 1,
        }),
      },
    ]);
  });

  it('filters by company or individual', async () => {
    const report = await reviewer.membershipStatistics.report({
      year: 2025,
      contactType: 'customer',
    });

    expect(rowsOf(report).map(({ key }) => key)).toEqual(['3 tour_guide new']);
    expect(report.membershipTypes.every(({ contactType }) => contactType === 'customer')).toBe(
      true,
    );
  });

  it('owes a renewal from the month after the term ends', async () => {
    const report = await reviewer.membershipStatistics.report({ year: 2026 });

    expect(rowsOf(report)).toEqual([
      { key: '1 tour_operator renewal', ...tally({ pendingCount: 2, pendingAmount: 2_400_000 }) },
    ]);
  });

  it('counts registrations by their current staff status', async () => {
    const { statuses } = await reviewer.membershipStatistics.report({ year: 2025 });

    expect(statuses).toEqual(
      expect.arrayContaining([
        { membershipTypeId: 'tour_operator', status: 'expired', count: 2 },
        { membershipTypeId: 'tour_operator', status: 'pending', count: 2 },
        { membershipTypeId: 'tour_guide', status: 'pending', count: 1 },
        { membershipTypeId: 'travel_agent', status: 'materials_ended', count: 1 },
      ]),
    );
    expect(statuses).toHaveLength(4);
  });

  it('needs the registration view permission', async () => {
    await expect(
      staff([PERMISSIONS.companies.view]).membershipStatistics.report({ year: 2025 }),
    ).rejects.toThrow('mto.registration.view');
  });
});
