import { randomUUID } from 'node:crypto';
import { foreignKey, index, text, boolean, timestamp, unique } from 'drizzle-orm/pg-core';
import { table } from '#/db/table.ts';

export const categories = table(
  'categories',
  {
    id: text().primaryKey().$defaultFn(randomUUID),
    orgId: text().notNull(),
    nameEn: text().notNull(),
    nameMn: text().notNull(),
    logo: text().notNull().default(''),
    parentId: text(),
    isActive: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    unique('mto_categories_org_id_key').on(t.orgId, t.id),
    foreignKey({
      name: 'mto_categories_org_parent_fk',
      columns: [t.orgId, t.parentId],
      foreignColumns: [t.orgId, t.id],
    }),
    index('mto_categories_org_parent_idx').on(t.orgId, t.parentId),
    index('mto_categories_org_created_idx').on(t.orgId, t.createdAt.desc(), t.id.desc()),
  ],
);
