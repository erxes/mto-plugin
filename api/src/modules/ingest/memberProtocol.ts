import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { JobApplication } from '#/modules/jobOffers/applications.ts';
import { Fields } from '#/modules/jobOffers/jobOffers.ts';
import { jobOffers } from '#/modules/jobOffers/schema.ts';
import { CustomerReview } from '#/modules/registration/customerReview.ts';
import { Registration } from '#/modules/registration/contracts.ts';

const LANGUAGES = ['mn', 'en'] as const;

export type Language = (typeof LANGUAGES)[number];

export const LanguageQuery = z.object({ language: z.enum(LANGUAGES).default('mn') });

const Condition = z.object({
  key: z.string(),
  value: z.union([z.string(), z.boolean()]),
  also: z.object({ key: z.string(), value: z.union([z.string(), z.boolean()]) }).optional(),
});

const Field = z.object({
  key: z.string(),
  kind: z.string(),
  label: z.string(),
  required: z.boolean(),
  options: z.array(z.object({ value: z.string(), label: z.string() })).nullish(),
  radio: z.boolean().optional(),
  acknowledgment: z.boolean().nullish(),
  location: z.string().optional(),
  locationPrefix: z.string().optional(),
  legacyKey: z.string().optional(),
  showWhen: Condition.optional(),
  hideWhen: Condition.optional(),
  otherOf: z.string().optional(),
});

const Form = z.object({
  tabs: z.array(
    z.object({
      key: z.string(),
      title: z.string(),
      groups: z.array(
        z.object({
          key: z.string(),
          title: z.string(),
          repeat: z.boolean(),
          fields: z.array(Field),
        }),
      ),
    }),
  ),
});

export const RegistrationAnswer = z.object({
  registration: Registration.pick({
    id: true,
    membershipTypeId: true,
    companyName: true,
    status: true,
    createdAt: true,
    answers: true,
    branchIds: true,
    renewalAnswers: true,
    renewalSubmittedAt: true,
  }).extend({ fileNames: z.record(z.string(), z.string()) }),
  review: CustomerReview.nullable(),
  form: Form.nullable(),
  renewalForm: Form.nullable(),
  branches: z.array(z.object({ id: z.string(), name: z.string() })),
  locations: z.object({
    capital: z.string(),
    aimags: z.array(z.string()),
    districts: z.record(z.string(), z.array(z.string())),
  }),
  fee: z.object({ joining: z.number(), annual: z.number(), oneTime: z.boolean() }).nullable(),
  bank: z.object({
    bank: z.string(),
    accountNumber: z.string(),
    iban: z.string(),
    accountName: z.string(),
  }),
});

export const SentAnswer = z.object({
  registration: Registration.pick({ id: true, status: true }),
});

export const UploadAnswer = z.object({ key: z.string(), name: z.string() });

export const CompanyJobInput = Fields.omit({ slug: true });

const CompanyJob = createSelectSchema(jobOffers).omit({
  orgId: true,
  branchId: true,
  companyId: true,
});

export const CompanyJobsAnswer = z.object({
  items: z.array(CompanyJob.extend({ applicationCount: z.number() })),
});

export const CompanyJobAnswer = CompanyJob;

export const ApplicationsAnswer = z.object({
  items: z.array(
    JobApplication.omit({ fileIds: true }).extend({
      files: z.array(z.object({ id: z.string(), name: z.string(), url: z.string().nullable() })),
    }),
  ),
});
