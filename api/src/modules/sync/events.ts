import { type DeliveredEvent, verifyCoreEvent } from '@erxes/plugin-sdk';
import { ORPCError } from '@orpc/server';
import express, { type Router } from 'express';
import { z } from 'zod';
import { config, PLUGIN } from '#/config.ts';
import { core } from '#/core.ts';
import { withOrg } from '#/db/client.ts';
import { contacts } from '#/db/schema.ts';
import { logger } from '#/logger.ts';
import { applyRegistrationPaidEvent } from '#/modules/registrationReview/payments.ts';
import {
  type ContactType,
  companyCopy,
  customerCopy,
  isContact,
  mergeContacts,
  refreshContact,
  removeContacts,
} from './copies.ts';

const MergePayload = z.object({ mergedIds: z.array(z.string()) });

const coreContact = async (orgId: string, contactType: ContactType, id: string) => {
  const client = core.forOrg(orgId);

  if (contactType === 'company') {
    const company = await client.companies.get({ id });

    return { id: company.id, copy: companyCopy(company) };
  }

  const customer = await client.customers.get({ id });

  return { id: customer.id, copy: customerCopy(customer) };
};

const refresh = async (orgId: string, contactType: ContactType, id: string) => {
  const linked = await withOrg(orgId, (tx) => tx.$count(contacts, isContact(contactType, id)));

  if (!linked) return;

  const { copy } = await coreContact(orgId, contactType, id);

  await withOrg(orgId, (tx) => refreshContact(tx, contactType, id, copy));
};

const remove = (orgId: string, contactType: ContactType, ids: string[]) =>
  withOrg(orgId, (tx) =>
    removeContacts(tx, contactType, ids, contactType === 'customer' ? ids : []),
  );

const merge = async (orgId: string, contactType: ContactType, subjectId: string, ids: string[]) => {
  const keeper = await coreContact(orgId, contactType, subjectId).catch((error: unknown) => {
    if (error instanceof ORPCError && error.code === 'NOT_FOUND') return null;

    throw error;
  });

  const aliases = [subjectId, ...ids];

  if (!keeper) {
    await remove(orgId, contactType, aliases);

    return;
  }

  await withOrg(orgId, async (tx) => {
    await mergeContacts(tx, contactType, keeper.id, aliases);
    await refreshContact(tx, contactType, keeper.id, keeper.copy);
  });
};

const applyEvent = async (event: DeliveredEvent) => {
  const orgId = event.organizationId;
  const { type, payload, subjectType, subjectId } = event.data;

  if (type === 'core.payment.paid') {
    await applyRegistrationPaidEvent(orgId, payload);

    return;
  }

  if (!subjectType || !subjectId) return;

  if (type === `core.${subjectType}.merged`) {
    const { mergedIds } = MergePayload.parse(payload);

    await merge(orgId, subjectType, subjectId, mergedIds);

    return;
  }

  if (type === `core.${subjectType}.deleted`) {
    await remove(orgId, subjectType, [subjectId]);

    return;
  }

  if (type === `core.${subjectType}.updated`) await refresh(orgId, subjectType, subjectId);
};

export const eventsRouter = (): Router => {
  const router = express.Router();

  router.post('/events', express.text({ type: '*/*', limit: '256kb' }), async (req, res) => {
    const body = typeof req.body === 'string' ? req.body : '';

    const event = await verifyCoreEvent(req.headers.authorization, body, {
      coreUrl: config.coreUrl,
      plugin: PLUGIN,
    }).catch(() => null);

    if (!event) {
      res.sendStatus(401);

      return;
    }

    try {
      await applyEvent(event);
      res.sendStatus(204);
    } catch (error) {
      logger.error({ err: error, eventId: event.id, type: event.type }, 'event not applied');
      res.sendStatus(500);
    }
  });

  return router;
};
