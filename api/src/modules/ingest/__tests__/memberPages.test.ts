import type { PluginMember } from '@erxes/plugin-sdk';
import { createRouterClient } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { contacts, registrationReviews, websiteRegistrations } from '#/db/schema.ts';
import { jobOffers } from '#/modules/jobOffers/schema.ts';
import { router } from '#/router.ts';
import { createApp } from '#/server.ts';

const ORG = 'org-member-pages';

const permissions: string[] = [PERMISSIONS.companies.view, PERMISSIONS.companies.manage];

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

let base = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']>;
let code = '';

const callWith = (bearer: string, method: string, path: string, body?: unknown) =>
  fetch(`${base}/api/network/v1${path}`, {
    method,
    headers: {
      authorization: `Bearer ${bearer}`,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const call = (method: string, path: string, body?: unknown) => callWith(code, method, path, body);

const Page = z.object({
  registration: z.object({ status: z.string(), membershipTypeId: z.string() }),
  review: z.object({ status: z.string() }).nullable(),
  form: z.object({
    tabs: z.array(
      z.object({
        key: z.string(),
        groups: z.array(
          z.object({
            repeat: z.boolean(),
            fields: z.array(z.object({ key: z.string(), label: z.string() })),
          }),
        ),
      }),
    ),
  }),
  branches: z.array(z.object({ id: z.string(), name: z.string() })),
  locations: z.object({ aimags: z.array(z.string()) }),
  fee: z.object({ joining: z.number(), annual: z.number() }),
  bank: z.object({ accountNumber: z.string() }),
});

const page = async (language = 'mn') =>
  Page.parse(await (await call('GET', `/registration?language=${language}`)).json());

beforeAll(async () => {
  await withOrg(ORG, async (tx) => {
    await tx.insert(contacts).values({
      orgId: ORG,
      contactType: 'company',
      contactId: 'hotel-1',
      membershipTypeId: 'hotel',
      name: 'Blue Sky Hotel',
      createdBy: 'website',
    });
    await tx.insert(websiteRegistrations).values({
      id: 'registration-1',
      orgId: ORG,
      customerId: 'customer-1',
      contactType: 'company',
      contactId: 'hotel-1',
      membershipTypeId: 'hotel',
      companyName: 'Blue Sky Hotel',
    });
    await tx.insert(jobOffers).values({
      id: 'mto-job',
      orgId: ORG,
      title: 'Office manager',
      slug: 'office-manager',
      status: 'published',
    });
  });

  await new Promise<void>((resolve) => {
    server = createApp().listen(0, () => resolve());
  });

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  base = `http://127.0.0.1:${address.port}`;

  ({ code } = await staff.companies.issueCode({ contactId: 'hotel-1' }));

  const member = { source: 'pms', sourceOrgId: 'hotel-org', name: 'Blue Sky Hotel PMS' };

  const connected = await call('POST', '/connect', { member });

  if (!connected.ok) throw new Error(`connect answered ${connected.status}`);
});

afterAll(() => {
  server.close();
});

describe("members' pages", () => {
  it('gives the workspace the form to fill, in its language', async () => {
    const draft = await page();

    expect(draft).toMatchObject({
      registration: { status: 'draft', membershipTypeId: 'hotel' },
      review: null,
      fee: { annual: 1_200_000 },
      bank: { accountNumber: '5179089467' },
    });
    expect(draft.locations.aimags).toHaveLength(21);

    const groups = draft.form.tabs.flatMap((tab) => tab.groups);

    expect(groups.some((group) => group.repeat)).toBe(true);
    expect(groups.flatMap((group) => group.fields).map((field) => field.key)).toContain(
      'registrationNumber',
    );

    const english = await page('en');

    expect(english.form.tabs.map((tab) => tab.key)).toEqual(draft.form.tabs.map((tab) => tab.key));
    expect(english.form.tabs[0]?.groups).not.toEqual(draft.form.tabs[0]?.groups);
    expect((await call('GET', '/registration?language=fr')).status).toBe(400);
  });

  it('sends the registration once and shows its review', async () => {
    const answers = { registrationNumber: '6112803', branchAssociationJoin: 'No' };

    expect((await call('PATCH', '/registration', { answers: [] })).status).toBe(400);
    expect((await call('PATCH', '/registration', { answers, branchIds: [] })).status).toBe(200);

    expect(await page()).toMatchObject({
      registration: { status: 'submitted' },
      review: { status: 'admin_pending' },
    });

    const again = await call('PATCH', '/registration', { answers: { registrationNumber: '1' } });

    expect(again.status).toBe(409);
    expect(await again.json()).toMatchObject({ code: 'CONFLICT' });
  });

  it('lets the company post job offers once the membership is accepted and paid', async () => {
    expect(await (await call('GET', '/my-jobs')).json()).toMatchObject({ code: 'NOT_A_MEMBER' });

    await withOrg(ORG, (tx) =>
      tx.insert(registrationReviews).values({
        id: 'registration-1',
        orgId: ORG,
        adminApprovedAt: new Date(),
        ceoApprovedAt: new Date(),
        paymentStatus: 'unpaid',
        membershipValidUntil: new Date('2099-12-31T00:00:00Z'),
      }),
    );

    expect((await call('GET', '/my-jobs')).status).toBe(403);

    await withOrg(ORG, (tx) =>
      tx
        .update(registrationReviews)
        .set({ paymentStatus: 'paid' })
        .where(eq(registrationReviews.id, 'registration-1')),
    );

    expect(await (await call('GET', '/my-jobs')).json()).toEqual({ items: [] });
    expect((await call('POST', '/my-jobs', { status: 'published' })).status).toBe(400);

    const made = z
      .object({ id: z.string() })
      .loose()
      .parse(
        await (
          await call('POST', '/my-jobs', { title: 'Front desk agent', status: 'published' })
        ).json(),
      );

    expect(made).toMatchObject({ companyName: 'Blue Sky Hotel', status: 'published' });

    const changed = await call('PATCH', `/my-jobs/${made.id}`, { location: 'Ulaanbaatar' });

    expect(await changed.json()).toMatchObject({
      title: 'Front desk agent',
      location: 'Ulaanbaatar',
    });
    expect((await call('PATCH', '/my-jobs/mto-job', { title: 'Taken' })).status).toBe(404);
    expect(await (await call('GET', '/my-jobs')).json()).toMatchObject({
      items: [{ id: made.id, applicationCount: 0 }],
    });
    expect(await (await call('GET', `/my-jobs/${made.id}/applications`)).json()).toEqual({
      items: [],
    });
    expect((await call('GET', '/my-jobs/mto-job/applications')).status).toBe(404);
    expect(await (await call('DELETE', `/my-jobs/${made.id}`)).json()).toEqual({ id: made.id });
    expect((await call('DELETE', '/my-jobs/mto-job')).status).toBe(404);
  });
});

describe('a company connected with a code MTO made by hand', () => {
  let handCode = '';

  const hand = (method: string, path: string, body?: unknown) =>
    callWith(handCode, method, path, body);

  beforeAll(async () => {
    await withOrg(ORG, (tx) =>
      tx.insert(contacts).values([
        {
          orgId: ORG,
          contactType: 'company',
          contactId: 'camp-1',
          membershipTypeId: 'tourist_camp',
          name: 'Gobi Camp',
          createdBy: 'staff-1',
        },
        {
          orgId: ORG,
          contactType: 'company',
          contactId: 'guide-co',
          membershipTypeId: 'tour_guide',
          name: 'Guide Company',
          createdBy: 'staff-1',
        },
      ]),
    );

    ({ code: handCode } = await staff.companies.issueCode({ contactId: 'camp-1' }));

    const member = { source: 'tms', sourceOrgId: 'camp-org', name: 'Gobi Camp TMS' };

    const connected = await hand('POST', '/connect', { member });

    if (!connected.ok) throw new Error(`connect answered ${connected.status}`);
  });

  it('starts its registration in the workspace and fills it there', async () => {
    expect(await (await hand('GET', '/registration?language=mn')).json()).toMatchObject({
      code: 'NO_REGISTRATION',
    });
    expect(await (await hand('GET', '/membership')).json()).toEqual({
      active: false,
      status: null,
      validUntil: null,
    });

    const started = Page.parse(await (await hand('POST', '/registration?language=en')).json());

    expect(started).toMatchObject({
      registration: { status: 'draft', membershipTypeId: 'tourist_camp' },
      review: null,
    });

    expect((await hand('POST', '/registration?language=mn')).status).toBe(200);

    const rows = await withOrg(ORG, (tx) =>
      tx
        .select({ customerId: websiteRegistrations.customerId })
        .from(websiteRegistrations)
        .where(eq(websiteRegistrations.contactId, 'camp-1')),
    );

    expect(rows).toEqual([{ customerId: null }]);

    const answers = { registrationNumber: '7001001', branchAssociationJoin: 'No' };

    expect((await hand('PATCH', '/registration', { answers, branchIds: [] })).status).toBe(200);
    expect(await (await hand('GET', '/registration?language=mn')).json()).toMatchObject({
      registration: { status: 'submitted' },
      review: { status: 'admin_pending' },
    });
    expect(await (await hand('POST', '/form-session')).json()).toMatchObject({
      code: 'NO_REGISTRATION',
    });
  });

  it('refuses a membership type with no registration form', async () => {
    const { code: guideCode } = await staff.companies.issueCode({ contactId: 'guide-co' });
    const member = { source: 'tms', sourceOrgId: 'guide-org', name: 'Guide TMS' };

    expect((await callWith(guideCode, 'POST', '/connect', { member })).status).toBe(200);

    const refused = await callWith(guideCode, 'POST', '/registration?language=mn');

    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({ code: 'BAD_REQUEST' });
  });
});
