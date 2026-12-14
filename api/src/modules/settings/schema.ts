import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { jsonb, text, unique } from 'drizzle-orm/pg-core';
import { table } from '#/db/table.ts';
import type { RegistrationFormValue } from './forms.ts';

export const mtoSettings = table(
  'settings',
  {
    id: text().primaryKey().$defaultFn(randomUUID),
    orgId: text().notNull(),
    instanceId: text().notNull().default(''),
    ceoUserIds: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    registrationFees: jsonb()
      .$type<Record<string, number>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    websitePortalId: text(),
    registrationForms: jsonb()
      .$type<Record<string, RegistrationFormValue>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    /** erxes.io's partner API, which makes members' PMS and TMS workspaces; empty: off. */
    partnerApiUrl: text().notNull().default(''),
    /** The vault secret holding the partner API's secret key (`xos_sk_…`). */
    partnerKeySecretId: text(),
    pmsApiUrl: text().notNull().default(''),
    tmsApiUrl: text().notNull().default(''),
    websiteUrl: text().notNull().default(''),
    websiteMessengerUrl: text().notNull().default(''),
    /** The system each company membership type gets; a type left out gets its default. */
    workspaceSystems: jsonb()
      .$type<Record<string, 'pms' | 'tms' | 'none'>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
  },
  (row) => [unique('mto_settings_org_id_key').on(row.orgId)],
);
