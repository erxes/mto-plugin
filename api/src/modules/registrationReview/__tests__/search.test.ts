import type { PluginMember } from '@erxes/plugin-sdk';
import { createRouterClient } from '@orpc/server';
import { beforeAll, describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { contacts, websiteRegistrations } from '#/db/schema.ts';
import { router } from '#/router.ts';

const ORG = 'org-search';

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

const reviewer = staff([PERMISSIONS.registrations.view, PERMISSIONS.companies.view]);
const contactsOnly = staff([PERMISSIONS.companies.view]);

beforeAll(async () => {
  await withOrg(ORG, async (tx) => {
    await tx.insert(contacts).values({
      orgId: ORG,
      contactType: 'company',
      contactId: 'company-1',
      membershipTypeId: 'tour_operator',
      name: 'Steppe Tours',
      createdBy: 'staff-1',
    });

    await tx.insert(websiteRegistrations).values({
      id: 'registration-1',
      orgId: ORG,
      contactType: 'company',
      contactId: 'company-1',
      membershipTypeId: 'tour_operator',
      status: 'submitted',
      answers: {
        profileBusinessNameMn: 'Тал Тур ХХК',
        legalEntityNameEn: 'Steppe Legal LLC',
        ownerLastName: 'Bat',
        ownerName: 'Dorj',
        staff: [{ name: 'Saraa Guide' }, 'not a row'],
      },
    });
  });
});

const ids = (rows: { items: { id: string }[] }) => rows.items.map(({ id }) => id);

describe('registration search', () => {
  it.each(['Тал Тур', 'Steppe Tours', 'steppe legal', 'Bat Dorj', 'Saraa'])(
    'finds the registration by %s',
    async (search) => {
      expect(ids(await reviewer.registrations.list({ search }))).toEqual(['registration-1']);
    },
  );

  it('finds nothing for a name the registration lacks', async () => {
    expect(ids(await reviewer.registrations.list({ search: 'Nomad' }))).toEqual([]);
  });

  it('finds the company by its registration names', async () => {
    const { items } = await reviewer.companies.list({
      membershipTypeId: 'tour_operator',
      search: 'Saraa',
    });

    expect(items.map(({ contactId }) => contactId)).toEqual(['company-1']);
  });

  it('keeps registration answers out of search for members who cannot see registrations', async () => {
    const byAnswer = await contactsOnly.companies.list({ search: 'Steppe Legal' });
    const byName = await contactsOnly.companies.list({ search: 'Steppe Tours' });

    expect(byAnswer.items).toEqual([]);
    expect(byName.items.map(({ contactId }) => contactId)).toEqual(['company-1']);
  });
});
