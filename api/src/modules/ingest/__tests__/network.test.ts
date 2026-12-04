import type { PluginMember } from '@erxes/plugin-sdk';
import { createRouterClient } from '@orpc/server';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { contacts } from '#/db/schema.ts';
import { router } from '#/router.ts';
import { createApp } from '#/server.ts';

const ORG = 'org-network';

const permissions: string[] = [
  PERMISSIONS.companies.view,
  PERMISSIONS.companies.manage,
  PERMISSIONS.touristStatistics.view,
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

let base = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']>;

const call = (code: string, method: string, path: string, body?: unknown) =>
  fetch(`${base}/api/network/v1${path}`, {
    method,
    headers: {
      authorization: `Bearer ${code}`,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const member = { source: 'pms', sourceOrgId: 'hotel-org', name: 'Blue Sky Hotel PMS' };

const stats = (sentAt: string, count: number) => ({
  sentAt,
  months: [
    {
      month: '2026-07',
      countries: [
        { code: 'cn', name: 'China', count },
        { code: 'CN', name: 'China', count: 2 },
        { code: '', name: 'Unknown', count: 1 },
      ],
    },
    { month: '2026-08', countries: [{ code: 'KR', name: 'Korea', count: 4 }] },
  ],
});

beforeAll(async () => {
  await withOrg(ORG, (tx) =>
    tx.insert(contacts).values({
      orgId: ORG,
      contactType: 'company',
      contactId: 'hotel-1',
      membershipTypeId: 'hotel',
      name: 'Blue Sky Hotel',
      createdBy: 'staff-1',
    }),
  );

  await new Promise<void>((resolve) => {
    server = createApp().listen(0, () => resolve());
  });

  const address = server.address();

  if (!address || typeof address === 'string') throw new Error('not listening on a port');

  base = `http://127.0.0.1:${address.port}`;
});

afterAll(() => {
  server.close();
});

describe('member network', () => {
  it('connects a member and keeps the counts its PMS sends', async () => {
    const { code } = await staff.companies.issueCode({ contactId: 'hotel-1' });

    expect(code).toMatch(/^mto1_/);
    expect((await call(code, 'PUT', '/stats', stats(new Date().toISOString(), 5))).status).toBe(
      409,
    );

    const connected = await call(code, 'POST', '/connect', { member });

    expect(connected.status).toBe(200);
    expect(await connected.json()).toEqual({
      network: { name: 'MTO', memberName: 'Blue Sky Hotel' },
      status: 'connected',
    });

    const sent = await call(code, 'PUT', '/stats', stats('2026-09-01T00:00:00Z', 5));

    expect(await sent.json()).toEqual({ status: 'connected', rows: 3 });

    const stale = await call(code, 'PUT', '/stats', stats('2026-08-01T00:00:00Z', 50));

    expect(await stale.json()).toEqual({ status: 'connected', rows: 0 });

    const link = await staff.companies.link({ contactId: 'hotel-1' });

    expect(link).toMatchObject({ status: 'connected', source: 'pms', sourceName: member.name });
    expect(link?.months).toEqual([
      { month: '2026-08', count: 4 },
      { month: '2026-07', count: 8 },
    ]);

    const { rows, linkedMembers } = await staff.touristStatistics.memberCounts({ year: 2026 });

    expect(linkedMembers).toBe(1);
    expect(rows.find((row) => row.countryCode === 'CN')).toMatchObject({
      month: 7,
      count: 7,
      membershipTypeId: 'hotel',
      source: 'pms',
    });
  });

  it('refuses a replaced code and a code from another organisation', async () => {
    const { code: old } = await staff.companies.issueCode({ contactId: 'hotel-1' });
    const { code } = await staff.companies.issueCode({ contactId: 'hotel-1' });

    expect((await call(old, 'GET', '/status')).status).toBe(401);
    expect((await call(code, 'POST', '/connect', { member })).status).toBe(200);

    const other = await call(code, 'POST', '/connect', { member: { ...member, sourceOrgId: 'x' } });

    expect(other.status).toBe(403);
    expect((await call(code, 'PUT', '/stats', { sentAt: 'soon', months: [] })).status).toBe(400);
  });

  it('stops a disconnected code and deletes the counts when staff remove the link', async () => {
    const { code } = await staff.companies.issueCode({ contactId: 'hotel-1' });

    await call(code, 'POST', '/connect', { member });
    expect((await call(code, 'POST', '/disconnect')).status).toBe(204);
    expect((await call(code, 'GET', '/status')).status).toBe(401);

    await staff.companies.removeLink({ contactId: 'hotel-1' });

    expect(await staff.companies.link({ contactId: 'hotel-1' })).toBeNull();
    expect((await staff.touristStatistics.memberCounts({ year: 2026 })).rows).toEqual([]);
  });
});
