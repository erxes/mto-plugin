import { z } from 'zod';
import { withOrg } from '#/db/client.ts';
import { listRegistrationFees, RegistrationFeeChange } from '#/modules/settings/fees.ts';
import { mtoSettings } from '#/modules/settings/schema.ts';
import { read } from './contracts.ts';

export const registrationFees = read
  .route({ method: 'GET', path: '/registration-fees' })
  .output(z.array(RegistrationFeeChange))
  .handler(async ({ context: { orgId } }) => {
    const [settings] = await withOrg(orgId, (tx) =>
      tx.select({ registrationFees: mtoSettings.registrationFees }).from(mtoSettings).limit(1),
    );

    return listRegistrationFees(settings?.registrationFees ?? {}).map(({ feeKey, amount }) => ({
      feeKey,
      amount,
    }));
  });
