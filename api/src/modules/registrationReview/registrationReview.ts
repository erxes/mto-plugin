import { registrationReviewApplications } from './applications.ts';
import { registrationReviewArchive } from './archive.ts';
import { registrationReviewDecisions } from './decisions.ts';
import { registrationReviewMoveAnswers } from './moveAnswers.ts';
import { registrationReviewPayments } from './payments.ts';
import { registrationReviewProperties } from './properties.ts';
import { registrationReviewQueries } from './queries.ts';
import { registrationReviewQuestions } from './questions.ts';
import { registrationReviewUploads } from './uploads.ts';

export const registrationReviewProcedures = {
  ...registrationReviewApplications,
  ...registrationReviewArchive,
  ...registrationReviewQueries,
  ...registrationReviewDecisions,
  ...registrationReviewPayments,
  ...registrationReviewProperties,
  ...registrationReviewQuestions,
  ...registrationReviewMoveAnswers,
  ...registrationReviewUploads,
};
