import { verifyPublicCall } from '@erxes/plugin-sdk';
import { OpenAPIHandler } from '@orpc/openapi/node';
import { onError, ORPCError } from '@orpc/server';
import express from 'express';
import { config, PLUGIN } from '#/config.ts';
import { logger } from '#/logger.ts';
import { asset } from './assets.ts';
import { cms, cmsAsset } from './cms.ts';
import { branches, categories, partners } from './directory.ts';
import { events } from './events.ts';
import { job, jobs } from './jobs.ts';
import { member, memberPicture, members } from './members.ts';
import { registrationCounts } from './registrationCounts.ts';
import { registrationFees } from './registrationFees.ts';
import { statistics } from './statistics.ts';

export const websiteRouter = {
  branches,
  partners,
  jobs,
  job,
  events,
  categories,
  statistics,
  members,
  member,
  memberPicture,
  registrationCounts,
  registrationFees,
  cms,
  cmsAsset,
  asset,
};

export const websiteApi = () => {
  const router = express.Router();

  const handler = new OpenAPIHandler(websiteRouter, {
    interceptors: [
      onError((error) => {
        if (!(error instanceof ORPCError) || error.status >= 500) logger.error(error);
      }),
    ],
  });

  router.use(express.raw({ type: () => true, limit: '1mb' }), async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();

    const body = Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : '';

    const call = await verifyPublicCall(req.headers.authorization, body, {
      coreUrl: config.coreUrl,
      plugin: PLUGIN,
    }).catch(() => null);

    if (!call) {
      res.sendStatus(401);

      return;
    }

    const { matched } = await handler.handle(req, res, {
      prefix: '/api/public/website',
      context: { orgId: call.orgId },
    });

    if (!matched) next();
  });

  return router;
};
