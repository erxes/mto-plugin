import { ORPCError } from '@orpc/server';
import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import { accountMe, endAccountSession, loginAccount, setAccountPassword } from './accounts.ts';

const Credentials = z.object({
  orgId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
  email: z.string().trim().toLowerCase().check(z.email()).max(254),
  password: z.string().min(8).max(128),
});

const BodyError = z.object({ status: z.union([z.literal(400), z.literal(413), z.literal(415)]) });

const credentialsOf = (body: unknown) => {
  const result = Credentials.safeParse(body);

  if (!result.success)
    throw new ORPCError('BAD_REQUEST', { message: 'Enter a valid email address and password' });

  return result.data;
};

const respond =
  (handler: (req: Request) => Promise<unknown>) => async (req: Request, res: Response) => {
    try {
      res.json(await handler(req));
    } catch (error) {
      if (error instanceof ORPCError) {
        res.status(error.status).json({ code: String(error.code), message: error.message });

        return;
      }

      req.log.error(
        { errorType: error instanceof Error ? error.name : typeof error },
        'customer account request failed',
      );
      res.status(500).json({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Customer account service is temporarily unavailable',
      });
    }
  };

export const customerAccountApi = () => {
  const router = express.Router();
  const json = express.json({ limit: '4kb' });
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  router.use((req, res, next) => {
    json(req, res, (error: unknown) => {
      if (!error) {
        next();

        return;
      }

      const parsed = BodyError.safeParse(error);
      res.status(parsed.success ? parsed.data.status : 400).json({
        code: 'BAD_REQUEST',
        message: 'Send a valid customer account request',
      });
    });
  });
  router.post(
    '/signup',
    respond((req) =>
      setAccountPassword(
        credentialsOf(req.body),
        req.headers.authorization,
        req.get('Origin'),
        'signup',
      ),
    ),
  );
  router.post(
    '/login',
    respond((req) => loginAccount(credentialsOf(req.body))),
  );
  router.post(
    '/reset',
    respond((req) =>
      setAccountPassword(
        credentialsOf(req.body),
        req.headers.authorization,
        req.get('Origin'),
        'reset',
      ),
    ),
  );
  router.get(
    '/me',
    respond((req) => accountMe(req.headers.authorization)),
  );
  router.post(
    '/sign-out',
    respond((req) => endAccountSession(req.headers.authorization)),
  );

  return router;
};
