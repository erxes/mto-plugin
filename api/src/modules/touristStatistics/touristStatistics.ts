import { memberCounts } from '#/modules/ingest/links.ts';
import { arrivalProcedures } from './arrivals.ts';
import { countryProcedures } from './countries.ts';
import { rangeSummary, summary } from './summary.ts';

export const touristStatisticProcedures = {
  summary,
  rangeSummary,
  memberCounts,
  ...countryProcedures,
  ...arrivalProcedures,
};
