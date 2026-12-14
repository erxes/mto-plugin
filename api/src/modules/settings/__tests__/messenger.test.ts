import type { PluginMember } from '@erxes/plugin-sdk';
import { createRouterClient } from '@orpc/server';
import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { websiteRouter } from '#/modules/website/public.ts';
import { router } from '#/router.ts';

const ORG = 'org-website-messenger';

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

const admin = staff([PERMISSIONS.settings.view, PERMISSIONS.settings.manage]);
const website = createRouterClient(websiteRouter, { context: { orgId: ORG } });

const SCRIPT = 'https://mto.example.com/plugins/frontline/widget/messenger.js?key=public-key';

describe('website messenger', () => {
  it('shows the messenger the settings name, and none once it is cleared', async () => {
    expect(await website.messenger({})).toEqual({ scriptUrl: null });

    await admin.settings.saveWebsiteMessenger({ websiteMessengerUrl: SCRIPT });

    expect(await admin.settings.get({})).toMatchObject({ websiteMessengerUrl: SCRIPT });
    expect(await website.messenger({})).toEqual({ scriptUrl: SCRIPT });

    await admin.settings.saveWebsiteMessenger({ websiteMessengerUrl: '' });

    expect(await website.messenger({})).toEqual({ scriptUrl: null });
  });

  it('takes only https addresses, from members who manage settings', async () => {
    await expect(
      admin.settings.saveWebsiteMessenger({ websiteMessengerUrl: 'http://mto.example.com/x.js' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(
      staff([PERMISSIONS.settings.view]).settings.saveWebsiteMessenger({
        websiteMessengerUrl: SCRIPT,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
