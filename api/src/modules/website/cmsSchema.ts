import { sql } from 'drizzle-orm';
import { check, index, jsonb, primaryKey, text } from 'drizzle-orm/pg-core';
import { table } from '#/db/table.ts';

export const CMS_SECTIONS = ['main', 'faq'] as const;
export const CMS_KINDS = ['categories', 'posts', 'field-groups'] as const;

export const cmsDocuments = table(
  'cms_documents',
  {
    orgId: text().notNull(),
    section: text({ enum: CMS_SECTIONS }).notNull(),
    kind: text({ enum: CMS_KINDS }).notNull(),
    id: text().notNull(),
    slug: text(),
    document: jsonb().$type<Record<string, unknown>>().notNull(),
  },
  (t) => [
    primaryKey({
      name: 'mto_cms_documents_pkey',
      columns: [t.orgId, t.section, t.kind, t.id],
    }),
    index('mto_cms_documents_org_slug_idx').on(t.orgId, t.section, t.kind, t.slug),
    check('mto_cms_documents_section_check', sql`${t.section} in ('main', 'faq')`),
    check(
      'mto_cms_documents_kind_check',
      sql`${t.kind} in ('categories', 'posts', 'field-groups')`,
    ),
    check(
      'mto_cms_documents_public_check',
      sql`jsonb_typeof(${t.document}) = 'object'
        and ${t.document}->>'_id' is not distinct from ${t.id}
        and (${t.kind} <> 'posts' or ${t.document}->>'status' is not distinct from 'published')
        and (${t.kind} <> 'categories' or coalesce(${t.document}->>'status', 'active') = 'active')`,
    ),
  ],
);
