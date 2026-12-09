import {
  bearerOf,
  verifyCoreAccessCheck,
  verifyCoreJob,
  verifyPluginCall,
  verifyPluginSession,
} from '@erxes/plugin-sdk';
import { pluginOpenApi } from '@erxes/plugin-sdk/openapi';
import { OpenAPIHandler } from '@orpc/openapi/node';
import { onError, ORPCError } from '@orpc/server';
import { BodyLimitPlugin, RPCHandler } from '@orpc/server/node';
import cors from 'cors';
import express from 'express';
import { pinoHttp } from 'pino-http';
import { config, PLUGIN } from '#/config.ts';
import { manifest } from '#/manifest.ts';
import { runJob } from '#/jobs.ts';
import { logger } from '#/logger.ts';
import { networkApi } from '#/modules/ingest/http.ts';
import { MAX_FILE_BYTES } from '#/modules/registration/files.ts';
import { registrationApi, registrationRouter } from '#/modules/registration/http.ts';
import { eventsRouter } from '#/modules/sync/events.ts';
import { websiteApi, websiteRouter } from '#/modules/website/public.ts';
import { companySignupApi, companySignupRouter } from '#/modules/workspaces/signup.ts';
import { router } from '#/router.ts';
import { timelineAccess } from '#/timelineAccess.ts';

const logFailure = (error: unknown) => {
  if (!(error instanceof ORPCError) || error.status >= 500) logger.error(error);
};

// The same procedures twice: RPC for the plugin UI, REST (documented below) for scripts.
const maxMemberBodySize = MAX_FILE_BYTES + 1024 * 1024;

const rpc = new RPCHandler(router, {
  interceptors: [onError(logFailure)],
  plugins: [new BodyLimitPlugin({ maxBodySize: maxMemberBodySize })],
});

const rest = new OpenAPIHandler(router, {
  interceptors: [onError(logFailure)],
  plugins: [new BodyLimitPlugin({ maxBodySize: maxMemberBodySize })],
});

/**
 * Settings › Developer › API reference shows it (the manifest's `api.docs`). Routes for
 * customers or a website get their own document with that `audience`.
 */
const memberDoc = pluginOpenApi(router, {
  plugin: PLUGIN,
  audience: 'member',
  title: manifest.title,
  version: manifest.version,
  description: manifest.description,
  server: `${config.publicUrl}/api`,
  prefix: '/v1',
});

const portalDoc = pluginOpenApi(
  { ...websiteRouter, me: registrationRouter, companySignup: companySignupRouter },
  {
    plugin: PLUGIN,
    audience: 'portal',
    title: `${manifest.title} portal API`,
    version: manifest.version,
    description:
      'Read published tourism content, and read, start and submit your tourism registration.',
    server: `${config.publicUrl}/api`,
    prefix: '/portal/v1',
  },
);

/**
 * Who is calling: the member behind a request from the plugin UI (a session token), or another
 * plugin reading for an organisation (a plugin call token, `userId` `plugin:<name>`, with the
 * permissions the owner approved for it). Null without a valid token of either kind.
 */
const memberOf = async (authorization: string | undefined) => {
  const token = bearerOf(authorization);

  if (!token) return null;

  const options = { coreUrl: config.coreUrl, plugin: PLUGIN };

  return verifyPluginSession(token, options)
    .catch(() => verifyPluginCall(token, options))
    .catch(() => null);
};

/** The API; requests log to `log` (tests pass their own). */
export const createApp = (log = logger) => {
  const app = express();

  app.disable('x-powered-by');
  app.use(pinoHttp({ logger: log }));
  // The plugin UI calls this API from web, at whatever address the organisation
  // uses (acme.app.erxes.io, its own domain). Any origin may: access is the
  // Bearer session token core issues, never a cookie, so CORS guards nothing here.
  app.use(
    ['/api/rpc', '/api/v1', '/api/openapi', '/api/portal/v1', '/ui'],
    cors({ origin: true, credentials: false, maxAge: 600 }),
  );

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/openapi/member.json', async (_req, res) => {
    res.json(await memberDoc);
  });

  app.get('/api/openapi/portal.json', async (_req, res) => {
    res.json(await portalDoc);
  });
  // Members' PMS and TMS send their tourist counts here with the member's connection code.
  app.use('/api/network/v1', networkApi());

  app.use('/api/portal/v1/me', registrationApi());
  app.use('/api/portal/v1/company-signup', companySignupApi());
  app.use('/api/portal/v1', websiteApi());

  // A 5-minute session token core issued for this member and plugin: erxes-ui's pluginFetch
  // adds it, and a script gets one from core with an API key. Another plugin's
  // `core.fetchPlugin` sends a plugin call token, which `reads(...)` checks the same way.
  for (const [prefix, handler] of [
    ['/api/rpc', rpc],
    ['/api/v1', rest],
  ] as const) {
    app.use(prefix, async (req, res, next) => {
      const member = await memberOf(req.headers.authorization);

      if (!member) {
        res.status(401).json({ message: 'Send a session token for this plugin from core' });

        return;
      }

      const { matched } = await handler.handle(req, res, { prefix, context: { member } });

      if (!matched) next();
    });
  }

  app.use('/api', eventsRouter());

  // Core's jobs (`api/src/jobs.ts`). The token signs the raw body, so it stays text.
  app.post('/api/jobs/:name', express.text({ type: '*/*' }), async (req, res) => {
    const body = typeof req.body === 'string' ? req.body : '';

    const job = await verifyCoreJob(req.headers.authorization, body, {
      coreUrl: config.coreUrl,
      plugin: PLUGIN,
    }).catch(() => null);

    if (!job) {
      res.sendStatus(401);

      return;
    }

    // A throw answers 500 and core retries it.
    await runJob(job);
    res.sendStatus(204);
  });

  // Core asks whether a member may see a branch's Activity tab (`timelineAccess.ts`).
  app.post('/api/timelines/access', express.text({ type: '*/*' }), async (req, res) => {
    const body = typeof req.body === 'string' ? req.body : '';

    const check = await verifyCoreAccessCheck(req.headers.authorization, body, {
      coreUrl: config.coreUrl,
      plugin: PLUGIN,
    }).catch(() => null);

    if (!check) {
      res.sendStatus(401);

      return;
    }

    const allowed = await timelineAccess(check).catch((error: unknown) => {
      logger.warn({ err: error, type: check.type, id: check.id }, 'no timeline access answer');

      return false;
    });

    res.json({ allowed });
  });

  if (config.uiDir) app.use('/ui', express.static(config.uiDir));

  return app;
};
