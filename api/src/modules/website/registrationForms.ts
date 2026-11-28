import { z } from 'zod';
import { withOrg } from '#/db/client.ts';
import { RegistrationForm } from '#/modules/settings/forms.ts';
import { mtoSettings } from '#/modules/settings/schema.ts';
import { read } from './contracts.ts';

export const registrationForms = read
  .route({ method: 'GET', path: '/registration-forms' })
  .output(z.record(z.string(), RegistrationForm))
  .handler(async ({ context: { orgId } }) => {
    const [settings] = await withOrg(orgId, (tx) =>
      tx.select({ registrationForms: mtoSettings.registrationForms }).from(mtoSettings).limit(1),
    );

    return settings?.registrationForms ?? {};
  });
