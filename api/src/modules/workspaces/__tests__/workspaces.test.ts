import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createRouterClient } from '@orpc/server';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import { readFormSession } from '../formSession.ts';
import { withOrg } from '#/db/client.ts';
import { contactLinks, contacts, websiteRegistrations } from '#/db/schema.ts';
import { mtoSettings } from '#/modules/settings/schema.ts';
import { createApp } from '#/server.ts';
import { workspaceRouter } from '../customer.ts';
import { provisionLink } from '../provision.ts';

const vault = new Map<string, string>();

vi.mock('#/modules/workspaces/vault.ts', () => ({
  seal: (_orgId: string, value: string, id: string | null) => {
    const key = id ?? `secret-${vault.size + 1}`;

    vault.set(key, value);

    return Promise.resolve(key);
  },
  unseal: (_orgId: string, id: string) => Promise.resolve(vault.get(id) ?? ''),
}));

const ORG = 'org-workspaces';
const WORKSPACE_ORG = 'core-org-hotel';

interface Seen {
  path: string;
  headers: IncomingMessage['headers'];
  body: Record<string, unknown>;
}

const partnerSeen: Seen[] = [];
const memberSeen: Seen[] = [];
let memberAnswer = { status: 202, body: { accepted: true } as unknown };

const partnerAnswers: Record<string, unknown> = {
  '/auth/token': { accessToken: 'portal-token', expiresIn: 900 },
  '/customers/auth/code': { sent: true, expiresIn: 600 },
  '/customers/auth/verify': {
    customerToken: 'owner-token',
    expiresIn: 86400,
    customer: { id: 'owner-1', email: 'owner@hotel.mn', name: 'Owner' },
  },
  '/organizations': {
    organization: {
      id: 'partner-org-1',
      name: 'Blue Sky Hotel',
      subdomain: 'bluesky',
      workspaceUrl: 'https://bluesky.xos.erxes.io',
      coreOrganizationId: WORKSPACE_ORG,
      status: 'active',
    },
  },
  '/organizations/open': {
    url: 'https://bluesky.xos.erxes.io/core/v1/saas/login?token=x',
    expiresIn: 300,
  },
};

const read = async (req: IncomingMessage): Promise<Record<string, unknown>> => {
  let text = '';

  for await (const chunk of req) text += String(chunk);

  const body: unknown = text ? JSON.parse(text) : {};

  return body && typeof body === 'object' ? Object.fromEntries(Object.entries(body)) : {};
};

const listen = (server: Server) =>
  new Promise<string>((resolve) => {
    server.listen(0, () => {
      const address = server.address();

      resolve(typeof address === 'object' && address ? `http://127.0.0.1:${address.port}` : '');
    });
  });

const answerPartner = async (req: IncomingMessage, res: ServerResponse) => {
  const body = await read(req);

  partnerSeen.push({ path: req.url ?? '', headers: req.headers, body });
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(partnerAnswers[req.url ?? ''] ?? {}));
};

const partner = createServer((req, res) => void answerPartner(req, res));

const answerMember = async (req: IncomingMessage, res: ServerResponse) => {
  const body = await read(req);

  memberSeen.push({ path: req.url ?? '', headers: req.headers, body });
  res.statusCode = memberAnswer.status;
  res.setHeader('content-type', 'application/json');
  res.end(JSON.stringify(memberAnswer.body));
};

const memberSystem = createServer((req, res) => void answerMember(req, res));

const app = createApp().listen(0);

const applicant = (ownerToken?: string) =>
  createRouterClient(workspaceRouter, {
    context: { customer: { orgId: ORG, customerId: 'customer-1' }, ownerToken },
  });

const linkRow = () =>
  withOrg(
    ORG,
    async (tx) =>
      (await tx.select().from(contactLinks).where(eq(contactLinks.contactId, 'hotel-1')))[0],
  );

let mtoBase = '';

const member = (sourceOrgId: string) => ({
  member: { source: 'pms', sourceOrgId, name: 'PMS' },
});

beforeAll(async () => {
  const [partnerUrl, memberUrl] = await Promise.all([listen(partner), listen(memberSystem)]);
  const address = app.address();

  mtoBase = typeof address === 'object' && address ? `http://127.0.0.1:${address.port}` : '';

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
    await tx.insert(mtoSettings).values({
      orgId: ORG,
      partnerApiUrl: partnerUrl,
      partnerKeySecretId: 'partner-key',
      pmsApiUrl: memberUrl,
    });
  });

  vault.set('partner-key', 'xos_sk_test');
});

afterAll(() => {
  partner.close();
  memberSystem.close();
  app.close();
});

describe('member workspaces', () => {
  it('offers a hotel a PMS workspace once the partner API is set', async () => {
    expect(await applicant().workspace({})).toEqual({
      available: true,
      connected: false,
      system: 'pms',
      companyName: 'Blue Sky Hotel',
      workspace: null,
    });
  });

  it('signs the owner in through the partner API with the portal token', async () => {
    await applicant().workspaceCode({ email: 'owner@hotel.mn' });
    const signed = await applicant().workspaceVerify({ email: 'owner@hotel.mn', code: '123456' });

    expect(signed.ownerToken).toBe('owner-token');
    expect(partnerSeen.find(({ path }) => path === '/auth/token')?.body).toEqual({
      key: 'xos_sk_test',
    });
    expect(partnerSeen.at(-1)?.headers['x-portal-token']).toBe('portal-token');
  });

  it('needs the owner token to make a workspace', async () => {
    await expect(applicant().workspaceCreate({ subdomain: 'bluesky' })).rejects.toMatchObject({
      code: 'OWNER_SIGN_IN_REQUIRED',
    });
  });

  it('makes the workspace with PMS and queues its connection', async () => {
    const made = await applicant('owner-token').workspaceCreate({ subdomain: 'BlueSky' });
    const create = partnerSeen.find(({ path }) => path === '/organizations');

    expect(create?.body).toEqual({
      name: 'Blue Sky Hotel',
      subdomain: 'bluesky',
      plugins: ['pms'],
    });
    expect(create?.headers.authorization).toBe('Bearer owner-token');
    expect(made.workspace).toMatchObject({
      workspaceUrl: 'https://bluesky.xos.erxes.io',
      provisionState: 'provisioning',
    });

    const link = await linkRow();

    expect(link).toMatchObject({ expectedOrgId: WORKSPACE_ORG, source: 'pms', status: 'issued' });
    await expect(
      applicant('owner-token').workspaceCreate({ subdomain: 'again' }),
    ).rejects.toMatchObject({ code: 'WORKSPACE_EXISTS' });
  });

  it('retries while the workspace is not ready, then hands it the code', async () => {
    const link = await linkRow();

    if (!link) throw new Error('no link');

    memberAnswer = { status: 409, body: { code: 'NOT_READY', message: 'not installed yet' } };
    await expect(provisionLink(ORG, link.id)).rejects.toMatchObject({ code: 'NOT_READY' });
    expect((await linkRow())?.provisionState).toBe('provisioning');

    memberAnswer = { status: 202, body: { accepted: true } };
    await provisionLink(ORG, link.id);

    const sent = memberSeen.at(-1);

    expect(sent?.path).toBe('/mto-in/v1/provision');
    expect(sent?.body).toMatchObject({ orgId: WORKSPACE_ORG, member: { name: 'Blue Sky Hotel' } });
    expect((await linkRow())?.provisionState).toBe('provisioned');
  });

  it('lets only the expected workspace connect with the code', async () => {
    const code = String(memberSeen.at(-1)?.body.code);

    const call = (path: string, body?: unknown) =>
      fetch(`${mtoBase}/api/network/v1${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { authorization: `Bearer ${code}`, 'content-type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });

    expect(await (await call('/status')).json()).toMatchObject({ expectedOrgId: WORKSPACE_ORG });

    expect((await call('/connect', member('another-org'))).status).toBe(403);
    expect((await call('/connect', member(WORKSPACE_ORG))).status).toBe(200);
  });

  it('opens the registration form on the website for the connected workspace', async () => {
    const code = String(memberSeen.at(-1)?.body.code);

    const open = () =>
      fetch(`${mtoBase}/api/network/v1/form-session`, {
        method: 'POST',
        headers: { authorization: `Bearer ${code}` },
      });

    expect(await (await open()).json()).toMatchObject({ code: 'WEBSITE_NOT_SET' });

    await withOrg(ORG, (tx) =>
      tx
        .update(mtoSettings)
        .set({ websiteUrl: 'https://mto.example' })
        .where(eq(mtoSettings.orgId, ORG)),
    );

    const { url } = z.object({ url: z.string() }).parse(await (await open()).json());
    const [page, session] = url.split('#session=');

    expect(page).toBe('https://mto.example/embed/registration');
    expect(readFormSession(session)).toEqual({
      orgId: ORG,
      customerId: 'customer-1',
      registrationId: 'registration-1',
    });
    expect(readFormSession(`${session?.slice(0, -2)}xx`)).toBeNull();
  });

  it('opens the workspace for its owner', async () => {
    expect((await applicant('owner-token').workspaceOpen({})).url).toContain('saas/login');
    expect(partnerSeen.at(-1)?.body).toEqual({ organizationId: 'partner-org-1' });
  });

  it('marks the provisioning failed on a refusal that is not worth retrying', async () => {
    const link = await linkRow();

    if (!link) throw new Error('no link');

    await withOrg(ORG, (tx) =>
      tx
        .update(contactLinks)
        .set({ provisionState: 'provisioning' })
        .where(eq(contactLinks.id, link.id)),
    );
    memberAnswer = { status: 403, body: { code: 'UNTRUSTED_MTO', message: 'not listed' } };
    await provisionLink(ORG, link.id);
    expect(await linkRow()).toMatchObject({
      provisionState: 'failed',
      provisionError: 'not listed',
    });
  });
});
