import { OpenAPIHandler } from '@orpc/openapi/node';
import { onError, ORPCError, os } from '@orpc/server';
import { BodyLimitPlugin } from '@orpc/server/node';
import express from 'express';
import { z } from 'zod';
import { logger } from '#/logger.ts';
import { verifyMtoAccountSession } from '#/modules/customer-account/accounts.ts';
import { customerEventImage, customerEvents } from '#/modules/website/events.ts';
import { Registration, StartRegistration, SubmitRegistration } from './contracts.ts';
import { CustomerReview, getCustomerReview } from './customerReview.ts';
import { MAX_FILE_BYTES, uploadRegistrationFile } from './files.ts';
import { getRegistration, type RegistrationCustomer, startRegistration } from './registrations.ts';
import { submitRegistration } from './submit.ts';

const customerProcedure = os.$context<{ customer: RegistrationCustomer }>();
const registration = z.object({ registration: Registration });

export const registrationRouter = {
  events: customerEvents,
  eventImage: customerEventImage,
  get: customerProcedure
    .route({ method: 'GET', path: '/registration', summary: 'Read my MTO registration' })
    .output(z.object({ registration: Registration.nullable() }))
    .handler(({ context }) => getRegistration(context.customer)),
  review: customerProcedure
    .route({ method: 'GET', path: '/registration/review', summary: 'Read my membership review' })
    .output(z.object({ review: CustomerReview.nullable() }))
    .handler(({ context }) => getCustomerReview(context.customer)),
  start: customerProcedure
    .route({ method: 'POST', path: '/registration', summary: 'Start my MTO registration' })
    .input(StartRegistration)
    .output(registration)
    .handler(({ context, input }) => startRegistration(context.customer, input)),
  submit: customerProcedure
    .route({
      method: 'PATCH',
      path: '/registration',
      summary: 'Submit my MTO registration',
      description: 'Submits a draft, or sends a rejected registration back for review.',
    })
    .input(SubmitRegistration)
    .output(registration)
    .handler(({ context, input }) => submitRegistration(context.customer, input)),
};

export const registrationApi = () => {
  const router = express.Router();

  const handler = new OpenAPIHandler(registrationRouter, {
    plugins: [new BodyLimitPlugin({ maxBodySize: 128 * 1024 })],
    interceptors: [
      onError((error) => {
        if (!(error instanceof ORPCError) || error.status >= 500) logger.error(error);
      }),
    ],
  });

  router.post(
    '/registration/files',
    express.raw({ type: () => true, limit: MAX_FILE_BYTES, inflate: false }),
    async (req, res) => {
      try {
        const customer = await verifyMtoAccountSession(req.headers.authorization);

        if (!customer) {
          throw new ORPCError('UNAUTHORIZED', { message: 'Sign in to MTO to continue' });
        }

        const upload = await uploadRegistrationFile(
          customer,
          req.get('x-mto-filename'),
          req.get('content-type'),
          req.body,
        );

        res.set('Cache-Control', 'no-store').json(upload);
      } catch (error) {
        if (!(error instanceof ORPCError)) throw error;

        res.status(error.status).json({ code: String(error.code), message: error.message });
      }
    },
  );

  router.use(async (req, res, next) => {
    if (
      req.path !== '/registration' &&
      req.path !== '/registration/review' &&
      req.path !== '/events' &&
      !/^\/events\/[^/]+\/image$/.test(req.path)
    ) {
      next();

      return;
    }

    const customer = await verifyMtoAccountSession(req.headers.authorization);

    if (!customer) {
      res.status(401).json({ code: 'UNAUTHORIZED', message: 'Sign in to MTO to continue' });

      return;
    }

    res.set('Cache-Control', 'no-store');

    const { matched } = await handler.handle(req, res, {
      prefix: '/api/customer',
      context: { customer },
    });

    if (!matched) next();
  });

  return router;
};
