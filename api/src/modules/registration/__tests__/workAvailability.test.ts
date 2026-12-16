import type { PluginMember } from '@erxes/plugin-sdk';
import { createRouterClient } from '@orpc/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { contacts, websiteRegistrations } from '#/db/schema.ts';
import { router } from '#/router.ts';
import { registrationRouter } from '../http.ts';

const ORG = 'org-work-availability';

const permissions: string[] = [
  PERMISSIONS.customers.view,
  PERMISSIONS.customers.manage,
  PERMISSIONS.companies.manage,
];

const staff = createRouterClient(router, {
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

const signedIn = (customerId: string) =>
  createRouterClient(registrationRouter, { context: { customer: { orgId: ORG, customerId } } });

beforeAll(async () => {
  await withOrg(ORG, async (tx) => {
    await tx.insert(contacts).values([
      {
        orgId: ORG,
        contactType: 'customer',
        contactId: 'guide-1',
        membershipTypeId: 'tour_guide',
        name: 'Saraa Bat',
        createdBy: 'website',
      },
      {
        orgId: ORG,
        contactType: 'company',
        contactId: 'hotel-1',
        membershipTypeId: 'hotel',
        name: 'Blue Sky Hotel',
        createdBy: 'website',
      },
    ]);
    await tx.insert(websiteRegistrations).values([
      {
        id: 'guide-registration',
        orgId: ORG,
        customerId: 'guide-1',
        contactType: 'customer',
        contactId: 'guide-1',
        membershipTypeId: 'tour_guide',
      },
      {
        id: 'hotel-registration',
        orgId: ORG,
        customerId: 'owner-1',
        contactType: 'company',
        contactId: 'hotel-1',
        membershipTypeId: 'hotel',
        companyName: 'Blue Sky Hotel',
      },
    ]);
  });
});

describe('work availability', () => {
  it('is set by the individual on the website and shown to staff on their detail', async () => {
    const guide = signedIn('guide-1');

    expect(await guide.workAvailability()).toEqual({ availableForWork: false });
    expect(await guide.setWorkAvailability({ availableForWork: true })).toEqual({
      availableForWork: true,
    });
    expect(await staff.customers.get({ contactId: 'guide-1' })).toMatchObject({
      availableForWork: true,
    });

    await staff.customers.update({ contactId: 'guide-1', availableForWork: false });

    expect(await guide.workAvailability()).toEqual({ availableForWork: false });
  });

  it('belongs to individuals only', async () => {
    await expect(signedIn('owner-1').workAvailability()).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(
      staff.companies.update({ contactId: 'hotel-1', availableForWork: true }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });
});
