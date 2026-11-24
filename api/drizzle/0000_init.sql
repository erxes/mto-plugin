CREATE TABLE "mto_branches" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"rights" text NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"leader_name" text DEFAULT '' NOT NULL,
	"leader_phone" text DEFAULT '' NOT NULL,
	"contact_name" text DEFAULT '' NOT NULL,
	"contact_phone" text DEFAULT '' NOT NULL,
	"website" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mto_contacts" (
	"org_id" text NOT NULL,
	"contact_type" text NOT NULL,
	"contact_id" text NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"email" text,
	"phone" text,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	"branch_id" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mto_contacts_pkey" PRIMARY KEY("org_id","contact_type","contact_id")
);
--> statement-breakpoint
ALTER TABLE "mto_contacts" ADD CONSTRAINT "mto_contacts_branch_id_mto_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."mto_branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mto_branches_org_created_idx" ON "mto_branches" USING btree ("org_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "mto_branches_org_name_key" ON "mto_branches" USING btree ("org_id",lower("name"));--> statement-breakpoint
CREATE INDEX "mto_contacts_org_type_created_idx" ON "mto_contacts" USING btree ("org_id","contact_type","created_at" DESC NULLS LAST,"contact_id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "mto_contacts_branch_idx" ON "mto_contacts" USING btree ("branch_id");--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_branches');--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_contacts');