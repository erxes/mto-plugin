import type { PluginMember } from '@erxes/plugin-sdk';
import { createRouterClient } from '@orpc/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { branches, contacts, registrationReviews, websiteRegistrations } from '#/db/schema.ts';
import { registrationRouter } from '#/modules/registration/http.ts';
import { router } from '#/router.ts';

const ORG = 'org-job-applications';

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

const staff = client('staff-1', [
  PERMISSIONS.jobOffers.view,
  PERMISSIONS.jobOffers.manage,
  PERMISSIONS.branches.manage,
]);

const managerA = client('manager-a', [PERMISSIONS.jobOffers.branchManage]);
const managerB = client('manager-b', [PERMISSIONS.jobOffers.branchManage]);

const website = (customerId: string) =>
  createRouterClient(registrationRouter, { context: { customer: { orgId: ORG, customerId } } });

const guide = website('guide-1');
const company = website('company-owner');

const application = { name: 'Saraa Bat', email: 'saraa@example.com', phone: '99112233' };

const member = (id: string, customerId: string, contactType: 'customer' | 'company') => ({
  id,
  orgId: ORG,
  customerId,
  contactType,
  contactId: `${id}-contact`,
  membershipTypeId: contactType === 'customer' ? ('tour_guide' as const) : ('hotel' as const),
  status: 'submitted' as const,
});

const paid = (id: string) => ({
  id,
  orgId: ORG,
  adminApprovedAt: new Date(),
  ceoApprovedAt: new Date(),
  paymentStatus: 'manual_verified' as const,
  membershipValidUntil: new Date('2099-12-31T00:00:00Z'),
});

const registrations = [
  member('guide-registration', 'guide-1', 'customer'),
  member('hotel-registration', 'company-owner', 'company'),
];

beforeAll(async () => {
  await withOrg(ORG, async (tx) => {
    await tx.insert(branches).values([
      { id: 'branch-a', orgId: ORG, name: 'Branch A', category: 'market', rights: 'full' },
      { id: 'branch-b', orgId: ORG, name: 'Branch B', category: 'market', rights: 'full' },
    ]);
    await tx.insert(contacts).values(
      registrations.map(({ contactType, contactId, membershipTypeId }) => ({
        orgId: ORG,
        contactType,
        contactId,
        membershipTypeId,
        createdBy: 'website',
      })),
    );
    await tx.insert(websiteRegistrations).values(registrations);
    await tx
      .insert(registrationReviews)
      .values([paid('guide-registration'), paid('hotel-registration')]);
  });

  await staff.branches.addManager({ id: 'branch-a', userId: 'manager-a' });
  await staff.branches.addManager({ id: 'branch-b', userId: 'manager-b' });
});

describe('job offers by branch associations', () => {
  it('posts for the branch the manager manages, and only there', async () => {
    const offer = await managerA.jobOffers.create({ title: 'Guide', status: 'published' });

    expect(offer).toMatchObject({ branchId: 'branch-a', branchName: 'Branch A' });
    await expect(
      managerA.jobOffers.create({ title: 'Driver', branchId: 'branch-b' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await managerA.jobOffers.update({ id: offer.id, branchId: null })).branchId).toBe(
      'branch-a',
    );
    await expect(managerB.jobOffers.update({ id: offer.id, title: 'Taken' })).rejects.toMatchObject(
      { code: 'NOT_FOUND' },
    );

    await staff.jobOffers.create({ title: 'Office manager', status: 'published' });

    expect((await managerA.jobOffers.list({})).items.map(({ title }) => title)).toEqual(['Guide']);
    expect((await managerB.jobOffers.list({})).items).toEqual([]);
    expect((await staff.jobOffers.list({})).totalCount).toBe(2);
    expect(await managerA.jobOffers.access({})).toMatchObject({
      canManage: true,
      canManageAll: false,
      branches: [{ id: 'branch-a', name: 'Branch A' }],
    });
  });
});

describe('applications from individual members', () => {
  it('takes one application per member for an open job', async () => {
    const [offer] = (await managerA.jobOffers.list({})).items;

    if (!offer) throw new Error('no job offer');

    const draft = await staff.jobOffers.create({ title: 'Not yet' });

    await expect(company.jobApplication({ id: offer.id, ...application })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(guide.jobApplication({ id: draft.id, ...application })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });

    const sent = await guide.jobApplication({ id: offer.slug, ...application, message: 'Hi' });

    expect(sent.jobOfferId).toBe(offer.id);
    await expect(guide.jobApplication({ id: offer.id, ...application })).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    expect((await guide.jobApplications({})).items).toMatchObject([{ jobOfferId: offer.id }]);
  });

  it('shows applications to whoever may see the job offer', async () => {
    const [offer] = (await managerA.jobOffers.list({})).items;

    if (!offer) throw new Error('no job offer');

    expect(await managerA.jobOffers.applications({ id: offer.id })).toMatchObject([
      { ...application, message: 'Hi', fileIds: [] },
    ]);
    expect(await staff.jobOffers.applications({ id: offer.id })).toHaveLength(1);
    await expect(managerB.jobOffers.applications({ id: offer.id })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });
});
