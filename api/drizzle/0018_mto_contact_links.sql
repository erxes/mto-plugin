CREATE TABLE "mto_contact_links" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"contact_type" text NOT NULL,
	"contact_id" text NOT NULL,
	"code_hash" text,
	"status" text DEFAULT 'issued' NOT NULL,
	"source" text,
	"source_org_id" text,
	"source_name" text DEFAULT '' NOT NULL,
	"connected_at" timestamp with time zone,
	"last_sent_at" timestamp with time zone,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mto_contact_links_org_id_key" UNIQUE("org_id","id")
);
--> statement-breakpoint
CREATE TABLE "mto_contact_tourist_counts" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"link_id" text NOT NULL,
	"month" date NOT NULL,
	"country_code" text DEFAULT '' NOT NULL,
	"country_name" text NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "mto_contact_tourist_counts_count_check" CHECK ("mto_contact_tourist_counts"."count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "mto_contact_links" ADD CONSTRAINT "mto_contact_links_contact_fkey" FOREIGN KEY ("org_id","contact_type","contact_id") REFERENCES "public"."mto_contacts"("org_id","contact_type","contact_id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "mto_contact_tourist_counts" ADD CONSTRAINT "mto_contact_tourist_counts_link_fkey" FOREIGN KEY ("org_id","link_id") REFERENCES "public"."mto_contact_links"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "mto_contact_links_contact_key" ON "mto_contact_links" USING btree ("org_id","contact_type","contact_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mto_contact_tourist_counts_key" ON "mto_contact_tourist_counts" USING btree ("org_id","link_id","month","country_code","country_name");--> statement-breakpoint
CREATE INDEX "mto_contact_tourist_counts_org_month_idx" ON "mto_contact_tourist_counts" USING btree ("org_id","month");--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_contact_links');--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_contact_tourist_counts');