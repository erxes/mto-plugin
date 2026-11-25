import { registrationReviewApplications } from './applications.ts';
import { registrationReviewDecisions } from './decisions.ts';
import { registrationReviewManualPayments } from './manualPayments.ts';
import { registrationReviewPayments } from './payments.ts';
import { registrationReviewQueries } from './queries.ts';
import { registrationReviewUploads } from './uploads.ts';

export const registrationReviewProcedures = {
  ...registrationReviewApplications,
  ...registrationReviewQueries,
  ...registrationReviewDecisions,
  ...registrationReviewManualPayments,
  ...registrationReviewPayments,
  ...registrationReviewUploads,
};
