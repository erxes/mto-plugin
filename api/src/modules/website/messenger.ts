import { z } from 'zod';
import { withOrg } from '#/db/client.ts';
import { mtoSettings } from '#/modules/settings/schema.ts';
import { read } from './contracts.ts';

export const messenger = read
  .route({ method: 'GET', path: '/messenger' })
  .output(z.object({ scriptUrl: z.string().nullable() }))
  .handler(async ({ context: { orgId } }) => {
    const [settings] = await withOrg(orgId, (tx) =>
      tx.select({ url: mtoSettings.websiteMessengerUrl }).from(mtoSettings).limit(1),
    );

    return { scriptUrl: settings?.url || null };
  });
