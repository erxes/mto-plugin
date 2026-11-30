import { registrationReviewApplications } from './applications.ts';
import { registrationReviewArchive } from './archive.ts';
import { registrationReviewDecisions } from './decisions.ts';
import { registrationReviewPayments } from './payments.ts';
import { registrationReviewProperties } from './properties.ts';
import { registrationReviewQueries } from './queries.ts';
import { registrationReviewUploads } from './uploads.ts';

export const registrationReviewProcedures = {
  ...registrationReviewApplications,
  ...registrationReviewArchive,
  ...registrationReviewQueries,
  ...registrationReviewDecisions,
  ...registrationReviewPayments,
  ...registrationReviewProperties,
  ...registrationReviewUploads,
};
