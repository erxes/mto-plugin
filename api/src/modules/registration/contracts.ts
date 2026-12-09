import { isoDate } from '@erxes/core-contract';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';
import { REGISTRATION_MEMBERSHIP_TYPE_IDS, websiteRegistrations } from '#/db/schema.ts';

const name = z.string().trim().min(1).max(100);

export const StartRegistration = z.union([
  z.strictObject({
    membershipTypeId: z.enum(REGISTRATION_MEMBERSHIP_TYPE_IDS.company),
    companyName: z.string().trim().min(1).max(200),
  }),
  z.strictObject({
    membershipTypeId: z.enum(REGISTRATION_MEMBERSHIP_TYPE_IDS.customer),
    firstName: name.optional(),
    lastName: name.optional(),
  }),
]);

export type StartRegistration = z.infer<typeof StartRegistration>;

const withinAnswerLimits = (answers: Record<string, unknown>) => {
  const queue: { value: unknown; depth: number }[] = [{ value: answers, depth: 0 }];

  for (const { value, depth } of queue) {
    if (depth > 12 || queue.length > 5000) return false;

    if (value && typeof value === 'object') {
      for (const child of Object.values(value)) queue.push({ value: child, depth: depth + 1 });
    }
  }

  return true;
};

export const RegistrationAnswers = z
  .record(z.string().min(1).max(200), z.unknown())
  .refine((answers) => Object.keys(answers).length <= 250 && withinAnswerLimits(answers), {
    message: 'Registration answers exceed the supported size',
  })
  .pipe(z.record(z.string(), z.json()));

const BranchId = z.string().trim().min(1).max(200);

export const RegistrationBranches = z
  .array(BranchId)
  .max(3)
  .refine((ids) => new Set(ids).size === ids.length, 'Choose distinct branches');

export const SubmitRegistration = z
  .strictObject({
    answers: RegistrationAnswers,
    branchId: BranchId.nullable().optional(),
    branchIds: RegistrationBranches.optional(),
  })
  .refine(
    ({ branchId, branchIds }) =>
      !branchIds || branchId === undefined || branchId === (branchIds[0] ?? null),
    'The primary branch must be first',
  );

export type SubmitRegistration = z.infer<typeof SubmitRegistration>;

export const Registration = createSelectSchema(websiteRegistrations, {
  createdAt: isoDate,
  renewalSubmittedAt: () => isoDate().nullable(),
})
  .pick({
    id: true,
    membershipTypeId: true,
    contactType: true,
    contactId: true,
    status: true,
    companyName: true,
    createdAt: true,
    answers: true,
    branchIds: true,
    renewalSubmittedAt: true,
  })
  .extend({
    contactId: z.string(),
    answers: RegistrationAnswers.nullable(),
    renewalAnswers: RegistrationAnswers.nullable(),
    fileNames: z.record(z.string(), z.string()).optional(),
  });
