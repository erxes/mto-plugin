import { and, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import type { Tx } from '#/db/client.ts';
import { reads } from '#/orpc.ts';
import { month as monthSchema, year as yearSchema } from './contracts.ts';
import { touristArrivals, touristCountries } from './schema.ts';

const statisticPoint = z.object({ label: z.string(), count: z.number() });

export const Statistic = z.object({
  year: z.number(),
  month: z.number(),
  previousYear: z.number(),
  hasArrivals: z.boolean(),
  yearTotal: z.number(),
  throughPreviousMonth: z.number(),
  changePercent: z.number().nullable(),
  monthTotal: z.number(),
  day: z.string().nullable(),
  dayTotal: z.number(),
  yearByCountry: z.array(statisticPoint),
  months: z.array(
    z.object({
      month: z.number(),
      previousYear: z.number(),
      selectedYear: z.number().nullable(),
    }),
  ),
  monthByCountry: z.array(statisticPoint),
  dayByCountry: z.array(statisticPoint),
});

const dayStart = (year: number, month: number) =>
  `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;

const count = sql<number>`sum(${touristArrivals.count})`.mapWith(Number);
const arrivalMonth = sql<number>`extract(month from ${touristArrivals.date})`.mapWith(Number);
const arrivalYear = sql<number>`extract(year from ${touristArrivals.date})`.mapWith(Number);

const topCountries = (tx: Tx, condition: ReturnType<typeof eq>, limit: number) =>
  tx
    .select({ label: touristCountries.name, count })
    .from(touristArrivals)
    .innerJoin(touristCountries, eq(touristCountries.id, touristArrivals.countryId))
    .where(condition)
    .groupBy(touristCountries.id)
    .having(sql`${count} > 0`)
    .orderBy(desc(count), touristCountries.name)
    .limit(limit);

const summaryTotals = (months: z.infer<typeof Statistic>['months'], selectedMonth: number) => {
  const completedMonths = months.slice(0, selectedMonth - 1);

  const throughPreviousMonth = completedMonths.reduce(
    (sum, point) => sum + (point.selectedYear ?? 0),
    0,
  );

  const previousThrough = completedMonths.reduce((sum, point) => sum + point.previousYear, 0);
  const monthTotal = months[selectedMonth - 1]?.selectedYear ?? 0;

  return {
    throughPreviousMonth,
    monthTotal,
    yearTotal: throughPreviousMonth + monthTotal,
    changePercent:
      previousThrough > 0
        ? Math.trunc(((throughPreviousMonth - previousThrough) / previousThrough) * 100)
        : null,
  };
};

export const SummaryInput = z.object({
  year: yearSchema.optional(),
  month: monthSchema.optional(),
});

export const summarizeArrivals = async (tx: Tx, input: z.infer<typeof SummaryInput>) => {
  const [latest] = await tx
    .select({ date: touristArrivals.date })
    .from(touristArrivals)
    .orderBy(desc(touristArrivals.date))
    .limit(1);

  const now = new Date();

  const selectedYear = input.year ?? (latest ? Number(latest.date.slice(0, 4)) : now.getFullYear());

  const selectedMonth =
    input.month ?? (latest ? Number(latest.date.slice(5, 7)) : now.getMonth() + 1);

  const previousYear = selectedYear - 1;
  const yearStart = dayStart(selectedYear, 1);
  const monthStart = dayStart(selectedYear, selectedMonth);
  const monthEnd = sql`(${monthStart}::date + interval '1 month')`;

  const aggregates = await tx
    .select({ year: arrivalYear, month: arrivalMonth, count })
    .from(touristArrivals)
    .where(
      and(
        gte(touristArrivals.date, dayStart(Math.max(1, previousYear), 1)),
        lt(touristArrivals.date, monthEnd),
      ),
    )
    .groupBy(arrivalYear, arrivalMonth);

  const rows = new Map(aggregates.map((row) => [`${row.year}-${row.month}`, row.count]));

  const months = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;

    return {
      month,
      previousYear: rows.get(`${previousYear}-${month}`) ?? 0,
      selectedYear: month <= selectedMonth ? (rows.get(`${selectedYear}-${month}`) ?? 0) : null,
    };
  });

  const yearPeriod = sql`${touristArrivals.date} >= ${yearStart} and ${touristArrivals.date} < ${monthEnd}`;
  const monthPeriod = sql`${touristArrivals.date} >= ${monthStart} and ${touristArrivals.date} < ${monthEnd}`;

  const [day] = await tx
    .select({ date: touristArrivals.date, count })
    .from(touristArrivals)
    .where(monthPeriod)
    .groupBy(touristArrivals.date)
    .orderBy(desc(touristArrivals.date))
    .limit(1);

  return {
    year: selectedYear,
    month: selectedMonth,
    previousYear,
    hasArrivals: Boolean(latest),
    ...summaryTotals(months, selectedMonth),
    day: day?.date ?? null,
    dayTotal: day?.count ?? 0,
    months,
    yearByCountry: await topCountries(tx, yearPeriod, 20),
    monthByCountry: await topCountries(tx, monthPeriod, 20),
    dayByCountry: day ? await topCountries(tx, eq(touristArrivals.date, day.date), 10) : [],
  };
};

export const summary = reads(PERMISSIONS.touristStatistics.view)
  .route({
    method: 'GET',
    summary:
      'Summarize tourist arrivals for a year and month (latest month with data by default): totals, change against last year in percent, and top countries',
  })
  .input(SummaryInput)
  .output(Statistic)
  .handler(({ input, context: { tx } }) => summarizeArrivals(tx, input));
