import { withOrg } from '#/db/client.ts';
import { Statistic, summarizeArrivals, SummaryInput } from '#/modules/touristStatistics/summary.ts';
import { read } from './contracts.ts';

export const statistics = read
  .route({ method: 'GET', path: '/statistics' })
  .input(SummaryInput)
  .output(Statistic)
  .handler(({ input, context: { orgId } }) => withOrg(orgId, (tx) => summarizeArrivals(tx, input)));
