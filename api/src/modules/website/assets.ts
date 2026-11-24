import { ORPCError } from '@orpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { type Tx, withOrg } from '#/db/client.ts';
import { categories, events, partners } from '#/db/schema.ts';
import { read, recordId } from './contracts.ts';
import { publicCategory } from './directory.ts';
import { publicEvent } from './events.ts';
import { imageUrl } from './media.ts';

const Kind = z.enum(['partners', 'events', 'categories']);

const selectImage = async (tx: Tx, kind: z.infer<typeof Kind>, id: string) => {
  switch (kind) {
    case 'partners':
      return tx.select({ url: partners.logo }).from(partners).where(eq(partners.id, id)).limit(1);
    case 'events':
      return tx
        .select({ url: events.image })
        .from(events)
        .where(and(eq(events.id, id), publicEvent))
        .limit(1);
    case 'categories':
      return tx
        .select({ url: categories.logo })
        .from(categories)
        .where(and(eq(categories.id, id), publicCategory))
        .limit(1);
  }
};

export const asset = read
  .route({ method: 'GET', path: '/assets/{kind}/{id}' })
  .input(z.object({ kind: Kind, id: recordId }))
  .output(z.object({ url: z.url() }))
  .handler(async ({ input, context: { orgId } }) => {
    const [row] = await withOrg(orgId, (tx) => selectImage(tx, input.kind, input.id));
    const url = await imageUrl(orgId, row?.url ?? '');

    if (!url) throw new ORPCError('NOT_FOUND', { message: 'Image not found' });

    return { url };
  });
