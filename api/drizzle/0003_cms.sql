CREATE TABLE "mto_cms_documents" (
	"org_id" text NOT NULL,
	"section" text NOT NULL,
	"kind" text NOT NULL,
	"id" text NOT NULL,
	"slug" text,
	"document" jsonb NOT NULL,
	CONSTRAINT "mto_cms_documents_pkey" PRIMARY KEY("org_id","section","kind","id"),
	CONSTRAINT "mto_cms_documents_section_check" CHECK ("mto_cms_documents"."section" in ('main', 'faq')),
	CONSTRAINT "mto_cms_documents_kind_check" CHECK ("mto_cms_documents"."kind" in ('categories', 'posts', 'field-groups')),
	CONSTRAINT "mto_cms_documents_public_check" CHECK (jsonb_typeof("mto_cms_documents"."document") = 'object'
        and "mto_cms_documents"."document"->>'_id' is not distinct from "mto_cms_documents"."id"
        and ("mto_cms_documents"."kind" <> 'posts' or "mto_cms_documents"."document"->>'status' is not distinct from 'published')
        and ("mto_cms_documents"."kind" <> 'categories' or coalesce("mto_cms_documents"."document"->>'status', 'active') = 'active'))
);
--> statement-breakpoint
CREATE INDEX "mto_cms_documents_org_slug_idx" ON "mto_cms_documents" USING btree ("org_id","section","kind","slug");
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_cms_documents');
