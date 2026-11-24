import { arrivalProcedures } from './arrivals.ts';
import { countryProcedures } from './countries.ts';
import { summary } from './summary.ts';

export const touristStatisticProcedures = { summary, ...countryProcedures, ...arrivalProcedures };
