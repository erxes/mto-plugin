import {
  foreignKey,
  index,
  integer,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { table } from '#/db/table.ts';

export const mtoCustomerAccounts = table(
  'customer_accounts',
  {
    orgId: text().notNull(),
    customerId: text().notNull(),
    email: text().notNull(),
    passwordHash: text().notNull(),
  },
  (t) => [
    primaryKey({ name: 'mto_customer_accounts_pkey', columns: [t.orgId, t.customerId] }),
    uniqueIndex('mto_customer_accounts_email_key').on(t.orgId, t.email),
  ],
);

export const mtoCustomerAccountSessions = table(
  'customer_account_sessions',
  {
    orgId: text().notNull(),
    customerId: text().notNull(),
    tokenHash: text().notNull(),
    proofSessionId: text(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    revokedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    primaryKey({ name: 'mto_customer_account_sessions_pkey', columns: [t.orgId, t.tokenHash] }),
    foreignKey({
      name: 'mto_customer_account_sessions_account_fk',
      columns: [t.orgId, t.customerId],
      foreignColumns: [mtoCustomerAccounts.orgId, mtoCustomerAccounts.customerId],
    }).onDelete('cascade'),
    uniqueIndex('mto_customer_account_sessions_proof_key').on(t.orgId, t.proofSessionId),
    index('mto_customer_account_sessions_customer_idx').on(t.orgId, t.customerId),
    index('mto_customer_account_sessions_expires_idx').on(t.orgId, t.expiresAt),
  ],
);

export const mtoCustomerLoginAttempts = table(
  'customer_login_attempts',
  {
    orgId: text().notNull(),
    emailHash: text().notNull(),
    attempts: integer().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({ name: 'mto_customer_login_attempts_pkey', columns: [t.orgId, t.emailHash] }),
    index('mto_customer_login_attempts_expires_idx').on(t.orgId, t.expiresAt),
  ],
);
