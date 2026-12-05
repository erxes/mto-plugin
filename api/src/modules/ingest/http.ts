import { bearerOf } from '@erxes/plugin-sdk';
import { eq } from 'drizzle-orm';
import express, { type NextFunction, type Request, type Response, Router } from 'express';
import type { z } from 'zod';
import { withOrg } from '#/db/client.ts';
import { contactLinks } from '#/db/schema.ts';
import {
  type Caller,
  connectLink,
  disconnectLink,
  formSession,
  linkStatus,
  NoRegistration,
  NotConnected,
  takeStats,
  WebsiteNotSet,
  WrongOrganization,
} from './calls.ts';
import { readCode, secretMatches } from './code.ts';
import {
  ConnectAnswer,
  ConnectBody,
  FormSessionAnswer,
  Stats,
  StatsAnswer,
  StatusAnswer,
} from './protocol.ts';

/**
 * The network protocol (`docs/network.md`) at `/api/network/v1`: a member's PMS or TMS calls it
 * with the member's connection code as the bearer token. Not member routes: the code is the caller.
 */
const callers = new WeakMap<Request, Caller>();

const refuse = (res: Response, status: number, code: string, message: string) => {
  res.status(status).json({ code, message });
};

/** The link the code names, when the code is its current one. */
const authenticate = async (req: Request, res: Response, next: NextFunction) => {
  const code = readCode(bearerOf(req.headers.authorization) ?? undefined);

  const link =
    code &&
    (await withOrg(code.orgId, async (tx) => {
      const [row] = await tx
        .select({ codeHash: contactLinks.codeHash })
        .from(contactLinks)
        .where(eq(contactLinks.id, code.linkId))
        .limit(1);

      return row;
    }));

  if (!code || !link || !secretMatches(code.secret, link.codeHash)) {
    return refuse(
      res,
      401,
      'INVALID_CODE',
      'This connection code is not valid: ask MTO for a new one',
    );
  }

  callers.set(req, { orgId: code.orgId, linkId: code.linkId });
  next();
};

const callerOf = (req: Request) => {
  const caller = callers.get(req);

  if (!caller) throw new Error('network call without a checked code');

  return caller;
};

/** The body parsed with `schema`, or a 400 with its issues under `code`. */
const parsed = <S extends z.ZodType>(schema: S, code: string, req: Request, res: Response) => {
  const result = schema.safeParse(req.body);

  if (result.success) return result.data;

  res.status(400).json({
    code,
    message: 'The body does not match the network protocol',
    issues: result.error.issues.slice(0, 100).map(({ path, message }) => ({ path, message })),
  });

  return undefined;
};

const json = express.json({ limit: '2mb' });

const status = (error: unknown) =>
  error instanceof Error && 'status' in error && typeof error.status === 'number'
    ? error.status
    : 500;

const failed = (error: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (error instanceof WrongOrganization) {
    return refuse(res, 403, 'WRONG_ORGANIZATION', 'This code is connected to another organisation');
  }

  if (error instanceof NotConnected) {
    return refuse(res, 409, 'NOT_CONNECTED', 'Call connect before sending counts');
  }

  if (error instanceof NoRegistration) {
    return refuse(res, 404, 'NO_REGISTRATION', 'This member has no registration from the website');
  }

  if (error instanceof WebsiteNotSet) {
    return refuse(res, 409, 'WEBSITE_NOT_SET', 'MTO has not set its website address yet');
  }

  if (status(error) === 413) return refuse(res, 413, 'TOO_LARGE', 'Send at most 2 MB');

  if (status(error) === 400) return refuse(res, 400, 'INVALID_JSON', 'The body is not JSON');

  next(error);
};

export const networkApi = () => {
  const router = Router();

  router.use(authenticate);

  router.post('/connect', json, async (req, res) => {
    const body = parsed(ConnectBody, 'INVALID_MEMBER', req, res);

    if (body) res.json(ConnectAnswer.parse(await connectLink(callerOf(req), body)));
  });

  router.put('/stats', json, async (req, res) => {
    const stats = parsed(Stats, 'INVALID_STATS', req, res);

    if (stats) res.json(StatsAnswer.parse(await takeStats(callerOf(req), stats)));
  });

  router.get('/status', async (req, res) => {
    res.json(StatusAnswer.parse(await linkStatus(callerOf(req))));
  });

  router.post('/form-session', async (req, res) => {
    res.json(FormSessionAnswer.parse(await formSession(callerOf(req))));
  });

  router.post('/disconnect', async (req, res) => {
    await disconnectLink(callerOf(req));
    res.sendStatus(204);
  });

  router.use(failed);

  return router;
};
