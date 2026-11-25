import { randomUUID } from 'node:crypto';
import { PERMISSIONS_EXTENSION, READS_EXTENSION } from '@erxes/core-contract';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { createApp } from '#/server.ts';
import { fakeCoreSessions } from '#/test/session.ts';

const Operation = z.object({
  operationId: z.string(),
  summary: z.string().optional(),
  [READS_EXTENSION]: z.literal(true).optional(),
  [PERMISSIONS_EXTENSION]: z.array(z.string()).optional(),
});

const MemberDoc = z.object({
  paths: z.record(z.string(), z.object({ post: Operation.optional(), get: Operation.optional() })),
});

let base = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']>;
let tokens: Awaited<ReturnType<typeof fakeCoreSessions>>;

beforeAll(async () => {
  tokens = await fakeCoreSessions();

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

const operations = async () => {
  const doc = MemberDoc.parse(await (await fetch(`${base}/api/openapi/member.json`)).json());

  return Object.values(doc.paths).flatMap((item) => [item.post, item.get].filter((op) => !!op));
};

const operation = async (id: string) => (await operations()).find((op) => op.operationId === id);

const post = (path: string, token: string, body: Record<string, unknown>) =>
  fetch(`${base}/api/v1/${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('the assistant calls the member routes', () => {
  it('creates an event whose dates are sent as JSON ISO date-times', async () => {
    const token = await tokens.session(`org-${randomUUID()}`, 'user-1', [
      PERMISSIONS.categories.manage,
      PERMISSIONS.events.manage,
    ]);

    const category = z
      .object({ id: z.string() })
      .parse(
        await (await post('categories/create', token, { nameEn: 'Tours', nameMn: 'Аялал' })).json(),
      );

    const response = await post('events/create', token, {
      titleEn: 'Naadam',
      titleMn: 'Наадам',
      startDate: '2026-07-11T10:00:00+08:00',
      endDate: '2026-07-13T18:00:00+08:00',
      categoryIds: [category.id],
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      titleEn: 'Naadam',
      startDate: '2026-07-11T02:00:00.000Z',
      endDate: '2026-07-13T10:00:00.000Z',
    });
  });

  it('lists events as a read and creates one as a write, each with its permission', async () => {
    expect(await operation('events.list')).toMatchObject({
      [READS_EXTENSION]: true,
      [PERMISSIONS_EXTENSION]: [PERMISSIONS.events.view, PERMISSIONS.events.branchManage],
    });

    const create = await operation('events.create');

    expect(create?.[READS_EXTENSION]).toBeUndefined();
    expect(create?.[PERMISSIONS_EXTENSION]).toEqual([
      PERMISSIONS.events.manage,
      PERMISSIONS.events.branchManage,
    ]);
  });

  it('says what every route does', async () => {
    const unsaid = (await operations())
      .filter((op) => !op.summary?.trim())
      .map((op) => op.operationId);

    expect(unsaid).toEqual([]);
  });
});
