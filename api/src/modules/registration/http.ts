import { OpenAPIHandler } from '@orpc/openapi/node';
import { onError, ORPCError, os } from '@orpc/server';
import { BodyLimitPlugin } from '@orpc/server/node';
import express, { type Request } from 'express';
import { z } from 'zod';
import { logger } from '#/logger.ts';
import {
  Apply,
  applyForJob,
  attachApplicationFile,
  JobApplication,
  myApplications,
} from '#/modules/jobOffers/applications.ts';
import { customerEventImage, customerEvents } from '#/modules/website/events.ts';
import {
  customerEventCollaboration,
  customerPrivateEvents,
} from '#/modules/website/privateEvents.ts';
import { websiteCallOf } from '#/modules/website/portal.ts';
import { workspaceRouter } from '#/modules/workspaces/customer.ts';
import { readFormSession } from '#/modules/workspaces/formSession.ts';
import { Registration, StartRegistration, SubmitRegistration } from './contracts.ts';
import { CustomerReview, getCustomerReview } from './customerReview.ts';
import { MAX_FILE_BYTES, registrationFileNames, uploadRegistrationFile } from './files.ts';
import {
  getRegistration,
  personalRegistrationId,
  type RegistrationCustomer,
  startRegistration,
} from './registrations.ts';
import { SubmitRenewal, submitRenewal } from './renewal.ts';
import { submitRegistration } from './submit.ts';
import { WorkAvailability, workAvailability } from './workAvailability.ts';

const customerProcedure = os.$context<{ customer: RegistrationCustomer }>();

const registration = z.object({ registration: Registration });

/** What a form session from a member's workspace may reach: its registration and nothing else. */
const FORM_PATHS = /^\/registration(\/review|\/files|\/renewal)?\/?$/;

const customerOf = async (req: Request): Promise<RegistrationCustomer> => {
  const { orgId, customerId } = await websiteCallOf(req);
  const sessionToken = req.get('x-mto-session');

  if (sessionToken !== undefined) {
    const session = readFormSession(sessionToken);

    if (session?.orgId !== orgId) {
      throw new ORPCError('UNAUTHORIZED', { message: 'Open the form again from your workspace' });
    }

    if (!FORM_PATHS.test(req.path)) {
      throw new ORPCError('FORBIDDEN', {
        message: 'A workspace form session reaches the form only',
      });
    }

    return { orgId, customerId: session.customerId, registrationId: session.registrationId };
  }

  if (!customerId) throw new ORPCError('UNAUTHORIZED', { message: 'Sign in to continue' });

  return { orgId, customerId, registrationId: await personalRegistrationId(orgId, customerId) };
};

export const registrationRouter = {
  ...workspaceRouter,
  events: customerEvents,
  eventImage: customerEventImage,
  privateEvents: customerPrivateEvents,
  eventCollaboration: customerEventCollaboration,
  get: customerProcedure
    .route({ method: 'GET', path: '/me/registration', summary: 'Read my MTO registration' })
    .output(z.object({ registration: Registration.nullable() }))
    .handler(async ({ context }) => {
      const owned = (await getRegistration(context.customer)).registration;

      return {
        registration: owned && {
          ...owned,
          fileNames: await registrationFileNames(context.customer.orgId, owned.fileIds),
        },
      };
    }),
  review: customerProcedure
    .route({ method: 'GET', path: '/me/registration/review', summary: 'Read my membership review' })
    .output(z.object({ review: CustomerReview.nullable() }))
    .handler(({ context }) => getCustomerReview(context.customer)),
  start: customerProcedure
    .route({ method: 'POST', path: '/me/registration', summary: 'Start my MTO registration' })
    .input(StartRegistration)
    .output(registration)
    .handler(({ context, input }) => startRegistration(context.customer, input)),
  submit: customerProcedure
    .route({
      method: 'PATCH',
      path: '/me/registration',
      summary: 'Submit my MTO registration',
      description: 'Submits a draft, or sends a rejected registration back for review.',
    })
    .input(SubmitRegistration)
    .output(registration)
    .handler(({ context, input }) => submitRegistration(context.customer, input)),
  renewal: customerProcedure
    .route({
      method: 'PUT',
      path: '/me/registration/renewal',
      summary: 'Send my membership renewal form',
    })
    .input(SubmitRenewal)
    .output(registration)
    .handler(({ context, input }) => submitRenewal(context.customer, input)),
  jobApplication: customerProcedure
    .route({ method: 'POST', path: '/me/jobs/{id}/application', summary: 'Apply for a job offer' })
    .input(Apply.extend({ id: z.string().trim().min(1).max(200) }))
    .output(JobApplication.pick({ id: true, jobOfferId: true, createdAt: true }))
    .handler(({ context, input: { id, ...input } }) => applyForJob(context.customer, id, input)),
  jobApplications: customerProcedure
    .route({ method: 'GET', path: '/me/jobs/applications', summary: 'The jobs I applied for' })
    .output(z.object({ items: z.array(z.object({ jobOfferId: z.string(), createdAt: z.date() })) }))
    .handler(async ({ context: { customer } }) => ({
      items: await myApplications(customer.orgId, customer.customerId),
    })),
  workAvailability: customerProcedure
    .route({
      method: 'GET',
      path: '/me/work-availability',
      summary: 'Whether I am available for work',
    })
    .output(WorkAvailability)
    .handler(({ context }) => workAvailability(context.customer)),
  setWorkAvailability: customerProcedure
    .route({
      method: 'PUT',
      path: '/me/work-availability',
      summary: 'Show whether I am available for work',
    })
    .input(WorkAvailability)
    .output(WorkAvailability)
    .handler(({ context, input }) => workAvailability(context.customer, input)),
};

const uploadRoute = (
  router: express.Router,
  path: string,
  store: (customer: RegistrationCustomer, req: Request) => Promise<unknown>,
) =>
  router.post(
    path,
    express.raw({ type: () => true, limit: MAX_FILE_BYTES, inflate: false }),
    async (req, res) => {
      try {
        const upload = await store(await customerOf(req), req);

        res.set('Cache-Control', 'no-store').json(upload);
      } catch (error) {
        if (!(error instanceof ORPCError)) throw error;

        res.status(error.status).json({ code: String(error.code), message: error.message });
      }
    },
  );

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

  uploadRoute(router, '/registration/files', (customer, req) =>
    uploadRegistrationFile(customer, req.get('x-mto-filename'), req.get('content-type'), req.body),
  );

  uploadRoute(router, '/jobs/:id/application/files', (customer, req) =>
    attachApplicationFile(
      customer,
      String(req.params.id),
      req.get('x-mto-filename'),
      req.get('content-type'),
      req.body,
    ),
  );

  router.use(async (req, res, next) => {
    const customer = await customerOf(req).catch((error: unknown) => {
      if (!(error instanceof ORPCError)) throw error;

      res.status(error.status).json({ code: String(error.code), message: error.message });
    });

    if (!customer) return;

    res.set('Cache-Control', 'no-store');

    const { matched } = await handler.handle(req, res, {
      prefix: '/api/portal/v1',
      context: { customer, ownerToken: req.get('x-owner-token') || undefined },
    });

    if (!matched) next();
  });

  return router;
};
