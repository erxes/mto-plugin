import type { RouterClient } from '@orpc/server';
import { branchProcedures } from '#/modules/branches/branches.ts';
import { categoryProcedures } from '#/modules/categories/categories.ts';
import { contactProcedures } from '#/modules/contacts/contacts.ts';
import { eventProcedures } from '#/modules/events/events.ts';
import { linkProcedures } from '#/modules/ingest/links.ts';
import { memberProcedures } from '#/modules/ingest/members.ts';
import { jobOfferProcedures } from '#/modules/jobOffers/jobOffers.ts';
import { membershipStatisticProcedures } from '#/modules/membershipStatistics/membershipStatistics.ts';
import { partnerProcedures } from '#/modules/partners/partners.ts';
import { registrationReviewProcedures } from '#/modules/registrationReview/registrationReview.ts';
import { settingsProcedures } from '#/modules/settings/settings.ts';
import { touristStatisticProcedures } from '#/modules/touristStatistics/touristStatistics.ts';

/** Every procedure, served at `/api/rpc/<group>/<name>`. */
export const router = {
  companies: { ...contactProcedures('company'), ...linkProcedures, ...memberProcedures },
  customers: contactProcedures('customer'),
  registrations: registrationReviewProcedures,
  membershipStatistics: membershipStatisticProcedures,
  branches: branchProcedures,
  categories: categoryProcedures,
  events: eventProcedures,
  jobOffers: jobOfferProcedures,
  partners: partnerProcedures,
  touristStatistics: touristStatisticProcedures,
  settings: settingsProcedures,
};

/** The typed client the UI builds (`ui/src/orpc.ts`). */
export type Client = RouterClient<typeof router>;
