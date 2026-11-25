import { compileFilter, escapeLike, type FilterFields } from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, desc, eq, getTableColumns, ilike, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import { reads, writes } from '#/orpc.ts';
import { writeError } from './constraintError.ts';
import {
  arrivalDetails,
  arrivalFields,
  arrivalSchema,
  listInput,
  recordInput,
  removeInput,
  removeOutput,
} from './contracts.ts';
import { touristArrivals as arrivals, touristCountries as countries } from './schema.ts';

const { orgId, ...columns } = getTableColumns(arrivals);
const countryName = sql<string>`(select ${countries.name} from ${countries} where ${countries.id} = ${arrivals.countryId})`;

const filterFields = {
  'subject.date': { type: 'date', expr: arrivals.date, dateOnly: true },
  'subject.year': { type: 'number', expr: sql`extract(year from ${arrivals.date})` },
  'subject.month': { type: 'select', expr: sql`extract(month from ${arrivals.date})::text` },
  'subject.countryId': { type: 'select', expr: arrivals.countryId },
  'subject.count': { type: 'number', expr: arrivals.count },
} satisfies FilterFields;

const listArrivals = reads(PERMISSIONS.touristStatistics.view)
  .route({
    method: 'GET',
    summary: 'List daily tourist arrival counts per country, newest date first, by country name',
  })
  .input(listInput)
  .output(
    z.object({
      items: z.array(arrivalDetails),
      nextCursor: z.string().nullable(),
      totalCount: z.number(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const condition = and(
      input.search ? ilike(countryName, `%${escapeLike(input.search)}%`) : undefined,
      compileFilter(filterFields, input.filter, { me: member.userId }),
    );

    const after = input.cursor
      ? sql`(${arrivals.date}, ${arrivals.id}) < (select ${arrivals.date}, ${arrivals.id} from ${arrivals} where ${arrivals.id} = ${input.cursor})`
      : undefined;

    const rows = await tx
      .select({ ...columns, countryName })
      .from(arrivals)
      .where(and(condition, after))
      .orderBy(desc(arrivals.date), desc(arrivals.id))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit);

    return {
      items,
      nextCursor: rows.length > input.limit ? (items.at(-1)?.id ?? null) : null,
      totalCount: await tx.$count(arrivals, condition),
    };
  });

const getArrival = reads(PERMISSIONS.touristStatistics.view)
  .route({ method: 'GET', summary: 'Get one arrival count by id, with its country name' })
  .input(recordInput)
  .output(arrivalDetails)
  .handler(async ({ input, context: { tx } }) => {
    const [arrival] = await tx
      .select({ ...columns, countryName })
      .from(arrivals)
      .where(eq(arrivals.id, input.id))
      .limit(1);

    if (!arrival) throw new ORPCError('NOT_FOUND', { message: 'No such arrival count' });

    return arrival;
  });

const createArrival = writes(PERMISSIONS.touristStatistics.manage)
  .route({
    summary:
      'Record how many tourists from a country arrived on a date (YYYY-MM-DD), one count per country and date',
  })
  .input(arrivalFields)
  .output(arrivalSchema)
  .handler(async ({ input, context: { tx, member } }) => {
    const [arrival] = await tx
      .insert(arrivals)
      .values({ ...input, orgId: member.orgId })
      .returning(columns)
      .catch(writeError('arrival'));

    if (!arrival) throw new ORPCError('INTERNAL_SERVER_ERROR');

    await recordActivity(tx, member.userId, {
      record: 'tourist_arrival',
      recordId: arrival.id,
      name: arrival.date,
      action: 'created',
      summary: `Added arrival count for ${arrival.date}`,
    });

    return arrival;
  });

const updateArrival = writes(PERMISSIONS.touristStatistics.manage)
  .route({ summary: "Change an arrival count's date (YYYY-MM-DD), country or number of tourists" })
  .input(arrivalFields.partial().extend(recordInput.shape))
  .output(arrivalSchema)
  .handler(async ({ input: { id, ...fields }, context: { tx, member } }) => {
    const [arrival] = await tx
      .update(arrivals)
      .set({ ...fields, updatedAt: new Date() })
      .where(eq(arrivals.id, id))
      .returning(columns)
      .catch(writeError('arrival'));

    if (!arrival) throw new ORPCError('NOT_FOUND', { message: 'No such arrival count' });

    await recordActivity(tx, member.userId, {
      record: 'tourist_arrival',
      recordId: arrival.id,
      name: arrival.date,
      action: 'updated',
      summary: `Updated arrival count for ${arrival.date}`,
    });

    return arrival;
  });

const removeArrivals = writes(PERMISSIONS.touristStatistics.manage)
  .route({ summary: 'Delete arrival counts by id, for good; this cannot be undone' })
  .input(removeInput)
  .output(removeOutput)
  .handler(async ({ input, context: { tx, member } }) => {
    const removed = await tx
      .delete(arrivals)
      .where(inArray(arrivals.id, input.ids))
      .returning({ id: arrivals.id, date: arrivals.date });

    await Promise.all(
      removed.map((arrival) =>
        recordActivity(tx, member.userId, {
          record: 'tourist_arrival',
          recordId: arrival.id,
          name: arrival.date,
          action: 'deleted',
          summary: `Deleted arrival count for ${arrival.date}`,
        }),
      ),
    );

    return removed;
  });

export const arrivalProcedures = {
  listArrivals,
  getArrival,
  createArrival,
  updateArrival,
  removeArrivals,
};
