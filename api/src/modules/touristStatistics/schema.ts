import { randomUUID } from 'node:crypto';
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { table } from '#/db/table.ts';

export const COUNTRY_NAME_INDEX = 'mto_tourist_countries_org_name_key';
export const ARRIVAL_DATE_COUNTRY_INDEX = 'mto_tourist_arrivals_org_date_country_key';
export const ARRIVAL_COUNTRY_FK = 'mto_tourist_arrivals_org_country_fk';

export const touristCountries = table(
  'tourist_countries',
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    orgId: text().notNull(),
    name: text().notNull(),
    code: text().notNull().default(''),
    order: integer().notNull().default(0),
    isActive: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique('mto_tourist_countries_org_id_key').on(t.orgId, t.id),
    uniqueIndex(COUNTRY_NAME_INDEX).on(t.orgId, sql`lower(${t.name})`),
    index('mto_tourist_countries_org_order_name_idx').on(t.orgId, t.order, t.name, t.id),
  ],
);

export const touristArrivals = table(
  'tourist_arrivals',
  {
    id: text()
      .primaryKey()
      .$defaultFn(() => randomUUID()),
    orgId: text().notNull(),
    date: date().notNull(),
    countryId: text().notNull(),
    count: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    foreignKey({
      name: ARRIVAL_COUNTRY_FK,
      columns: [t.orgId, t.countryId],
      foreignColumns: [touristCountries.orgId, touristCountries.id],
    }).onDelete('restrict'),
    check('mto_tourist_arrivals_count_check', sql`${t.count} >= 0`),
    uniqueIndex(ARRIVAL_DATE_COUNTRY_INDEX).on(t.orgId, t.date, t.countryId),
    index('mto_tourist_arrivals_org_country_idx').on(t.orgId, t.countryId),
    index('mto_tourist_arrivals_org_date_idx').on(t.orgId, t.date.desc(), t.id.desc()),
  ],
);
