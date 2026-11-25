import { compileFilter, escapeLike, type FilterFields } from '@erxes/plugin-sdk/filter';
import { ORPCError } from '@orpc/server';
import { and, eq, getTableColumns, ilike, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { recordActivity } from '#/activity.ts';
import { PERMISSIONS } from '#/core.ts';
import { reads, writes } from '#/orpc.ts';
import { writeError } from './constraintError.ts';
import {
  countryFields,
  countryOption,
  countrySchema,
  listInput,
  recordInput,
  removeInput,
  removeOutput,
} from './contracts.ts';
import { touristCountries as countries } from './schema.ts';

const { orgId, ...columns } = getTableColumns(countries);

const filterFields = {
  'subject.name': { type: 'text', expr: countries.name },
  'subject.code': { type: 'text', expr: countries.code },
  'subject.order': { type: 'number', expr: countries.order },
  'subject.isActive': { type: 'boolean', expr: countries.isActive },
} satisfies FilterFields;

const listCountries = reads(PERMISSIONS.touristStatistics.view)
  .route({
    method: 'GET',
    summary: 'List the countries tourist arrivals are counted for, in display order, by name',
  })
  .input(listInput)
  .output(
    z.object({
      items: z.array(countrySchema),
      nextCursor: z.string().nullable(),
      totalCount: z.number(),
    }),
  )
  .handler(async ({ input, context: { tx, member } }) => {
    const condition = and(
      input.search ? ilike(countries.name, `%${escapeLike(input.search)}%`) : undefined,
      compileFilter(filterFields, input.filter, { me: member.userId }),
    );

    const after = input.cursor
      ? sql`(${countries.order}, ${countries.name}, ${countries.id}) > (select ${countries.order}, ${countries.name}, ${countries.id} from ${countries} where ${countries.id} = ${input.cursor})`
      : undefined;

    const rows = await tx
      .select(columns)
      .from(countries)
      .where(and(condition, after))
      .orderBy(countries.order, countries.name, countries.id)
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit);

    return {
      items,
      nextCursor: rows.length > input.limit ? (items.at(-1)?.id ?? null) : null,
      totalCount: await tx.$count(countries, condition),
    };
  });

const countryOptions = reads(PERMISSIONS.touristStatistics.view)
  .route({
    method: 'GET',
    summary: 'List every country as id, name and active flag, in display order, for pickers',
  })
  .input(z.object({}))
  .output(z.array(countryOption))
  .handler(({ context: { tx } }) =>
    tx
      .select({ id: countries.id, name: countries.name, isActive: countries.isActive })
      .from(countries)
      .orderBy(countries.order, countries.name, countries.id),
  );

const getCountry = reads(PERMISSIONS.touristStatistics.view)
  .route({ method: 'GET', summary: 'Get one country by id' })
  .input(recordInput)
  .output(countrySchema)
  .handler(async ({ input, context: { tx } }) => {
    const [country] = await tx
      .select(columns)
      .from(countries)
      .where(eq(countries.id, input.id))
      .limit(1);

    if (!country) throw new ORPCError('NOT_FOUND', { message: 'No such country' });

    return country;
  });

const createCountry = writes(PERMISSIONS.touristStatistics.manage)
  .route({ summary: 'Add a country with a unique name, optional code and display order' })
  .input(countryFields)
  .output(countrySchema)
  .handler(async ({ input, context: { tx, member } }) => {
    const [country] = await tx
      .insert(countries)
      .values({ ...input, orgId: member.orgId })
      .returning(columns)
      .catch(writeError('country'));

    if (!country) throw new ORPCError('INTERNAL_SERVER_ERROR');

    await recordActivity(tx, member.userId, {
      record: 'tourist_country',
      recordId: country.id,
      name: country.name,
      action: 'created',
      summary: `Added country ${country.name}`,
    });

    return country;
  });

const updateCountry = writes(PERMISSIONS.touristStatistics.manage)
  .route({ summary: "Change a country's name, code, display order or active flag" })
  .input(countryFields.partial().extend(recordInput.shape))
  .output(countrySchema)
  .handler(async ({ input: { id, ...fields }, context: { tx, member } }) => {
    const [country] = await tx
      .update(countries)
      .set({ ...fields, updatedAt: new Date() })
      .where(eq(countries.id, id))
      .returning(columns)
      .catch(writeError('country'));

    if (!country) throw new ORPCError('NOT_FOUND', { message: 'No such country' });

    await recordActivity(tx, member.userId, {
      record: 'tourist_country',
      recordId: country.id,
      name: country.name,
      action: 'updated',
      summary: `Updated country ${country.name}`,
    });

    return country;
  });

const removeCountries = writes(PERMISSIONS.touristStatistics.manage)
  .route({
    summary: 'Delete countries by id, for good; a country with arrival counts cannot be removed',
  })
  .input(removeInput)
  .output(removeOutput)
  .handler(async ({ input, context: { tx, member } }) => {
    const removed = await tx
      .delete(countries)
      .where(inArray(countries.id, input.ids))
      .returning({ id: countries.id, name: countries.name })
      .catch(writeError('country'));

    await Promise.all(
      removed.map((country) =>
        recordActivity(tx, member.userId, {
          record: 'tourist_country',
          recordId: country.id,
          name: country.name,
          action: 'deleted',
          summary: `Deleted country ${country.name}`,
        }),
      ),
    );

    return removed;
  });

export const countryProcedures = {
  listCountries,
  countryOptions,
  getCountry,
  createCountry,
  updateCountry,
  removeCountries,
};
