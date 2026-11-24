import { randomUUID } from 'node:crypto';
import { index, text, timestamp } from 'drizzle-orm/pg-core';
import { table } from '#/db/table.ts';

export const PARTNER_TYPES = ['support', 'international', 'investor', 'partner'] as const;

const MAX_INLINE_PNG_LENGTH = 128 * 1024;
const PNG = /^data:image\/png;base64,iVBORw0KGgoAAAANSUhEUg[A-Za-z0-9+/]*={0,2}$/;

export const isInlinePng = (value: string) =>
  value.length <= MAX_INLINE_PNG_LENGTH && PNG.test(value);

export const partners = table(
  'partners',
  {
    id: text().primaryKey().$defaultFn(randomUUID),
    orgId: text().notNull(),
    type: text({ enum: PARTNER_TYPES }).notNull(),
    name: text().notNull(),
    logo: text().notNull().default(''),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [index('mto_partners_org_created_idx').on(t.orgId, t.createdAt.desc(), t.id.desc())],
);
