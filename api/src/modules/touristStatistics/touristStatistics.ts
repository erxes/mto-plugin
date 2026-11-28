import { arrivalProcedures } from './arrivals.ts';
import { countryProcedures } from './countries.ts';
import { rangeSummary, summary } from './summary.ts';

export const touristStatisticProcedures = {
  summary,
  rangeSummary,
  ...countryProcedures,
  ...arrivalProcedures,
};
