import { PortalRequestError, verifyPortalRequest } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import type { Request } from 'express';
import { config } from '#/config.ts';
import { withOrg } from '#/db/client.ts';
import { mtoSettings } from '#/modules/settings/schema.ts';

export const websiteCallOf = async (req: Request) => {
  const call = await verifyPortalRequest(
    {
      portalToken: req.get('x-portal-token'),
      authorization: req.get('authorization'),
      origin: req.get('origin'),
      ip: req.ip,
      visitorIp: req.get('x-visitor-ip'),
    },
    { coreUrl: config.coreUrl },
  ).catch((error: unknown) => {
    if (!(error instanceof PortalRequestError)) throw error;

    throw new ORPCError(error.code, { status: error.status, message: error.message });
  });

  const [settings] = await withOrg(call.orgId, (tx) =>
    tx.select({ portalId: mtoSettings.websitePortalId }).from(mtoSettings).limit(1),
  );

  if (settings?.portalId !== call.portalId) {
    throw new ORPCError('FORBIDDEN', { message: 'MTO is not on this portal' });
  }

  return { orgId: call.orgId, customerId: call.customer?.customerId ?? null };
};
