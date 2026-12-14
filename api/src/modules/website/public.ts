import { OpenAPIHandler } from '@orpc/openapi/node';
import { onError, ORPCError } from '@orpc/server';
import express from 'express';
import { logger } from '#/logger.ts';
import { asset } from './assets.ts';
import { cms, cmsAsset } from './cms.ts';
import { branches, categories, partners } from './directory.ts';
import { events } from './events.ts';
import { job, jobs } from './jobs.ts';
import { member, memberPicture, members } from './members.ts';
import { messenger } from './messenger.ts';
import { websiteCallOf } from './portal.ts';
import { registrationCounts } from './registrationCounts.ts';
import { registrationFees } from './registrationFees.ts';
import { registrationForms } from './registrationForms.ts';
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
  registrationForms,
  messenger,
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

  router.use(async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();

    const call = await websiteCallOf(req).catch((error: unknown) => {
      if (!(error instanceof ORPCError)) throw error;

      res.status(error.status).json({ code: String(error.code), message: error.message });
    });

    if (!call) return;

    const { matched } = await handler.handle(req, res, {
      prefix: '/api/portal/v1',
      context: { orgId: call.orgId },
    });

    if (!matched) next();
  });

  return router;
};
