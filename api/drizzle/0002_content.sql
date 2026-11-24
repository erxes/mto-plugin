ALTER TABLE "mto_branches" ADD CONSTRAINT "mto_branches_org_id_key" UNIQUE("org_id","id");
--> statement-breakpoint
CREATE TABLE "mto_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"name_en" text NOT NULL,
	"name_mn" text NOT NULL,
	"logo" text DEFAULT '' NOT NULL,
	"parent_id" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mto_categories_org_id_key" UNIQUE("org_id","id")
);
--> statement-breakpoint
CREATE TABLE "mto_event_categories" (
	"org_id" text NOT NULL,
	"event_id" text NOT NULL,
	"category_id" text NOT NULL,
	CONSTRAINT "mto_event_categories_pkey" PRIMARY KEY("org_id","event_id","category_id")
);
--> statement-breakpoint
CREATE TABLE "mto_events" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"title_en" text NOT NULL,
	"title_mn" text NOT NULL,
	"description_en" text DEFAULT '' NOT NULL,
	"description_mn" text DEFAULT '' NOT NULL,
	"image" text DEFAULT '' NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone NOT NULL,
	"location" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"visibility" text DEFAULT 'public' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"branch_association_id" text,
	"created_by" text NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"rejection_reason" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mto_events_org_id_key" UNIQUE("org_id","id"),
	CONSTRAINT "mto_events_dates_check" CHECK ("mto_events"."end_date" >= "mto_events"."start_date"),
	CONSTRAINT "mto_events_visibility_branch_check" CHECK ("mto_events"."visibility" <> 'branch_members' or "mto_events"."branch_association_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "mto_job_offers" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"company_name" text DEFAULT '' NOT NULL,
	"company_logo" text DEFAULT '' NOT NULL,
	"location" text DEFAULT '' NOT NULL,
	"employment_type" text DEFAULT 'full_time' NOT NULL,
	"salary_min" double precision,
	"salary_max" double precision,
	"salary_currency" text DEFAULT 'MNT' NOT NULL,
	"salary_negotiable" boolean DEFAULT false NOT NULL,
	"deadline" date,
	"summary" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"responsibilities" text[] DEFAULT '{}' NOT NULL,
	"requirements" text[] DEFAULT '{}' NOT NULL,
	"benefits" text[] DEFAULT '{}' NOT NULL,
	"contact_email" text DEFAULT '' NOT NULL,
	"contact_phone" text DEFAULT '' NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mto_partners" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"type" text NOT NULL,
	"name" text NOT NULL,
	"logo" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mto_tourist_arrivals" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"date" date NOT NULL,
	"country_id" text NOT NULL,
	"count" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mto_tourist_arrivals_count_check" CHECK ("mto_tourist_arrivals"."count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "mto_tourist_countries" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"name" text NOT NULL,
	"code" text DEFAULT '' NOT NULL,
	"order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mto_tourist_countries_org_id_key" UNIQUE("org_id","id")
);
--> statement-breakpoint
ALTER TABLE "mto_categories" ADD CONSTRAINT "mto_categories_org_parent_fk" FOREIGN KEY ("org_id","parent_id") REFERENCES "public"."mto_categories"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mto_event_categories" ADD CONSTRAINT "mto_event_categories_org_event_fk" FOREIGN KEY ("org_id","event_id") REFERENCES "public"."mto_events"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mto_event_categories" ADD CONSTRAINT "mto_event_categories_org_category_fk" FOREIGN KEY ("org_id","category_id") REFERENCES "public"."mto_categories"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mto_events" ADD CONSTRAINT "mto_events_org_branch_fk" FOREIGN KEY ("org_id","branch_association_id") REFERENCES "public"."mto_branches"("org_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mto_tourist_arrivals" ADD CONSTRAINT "mto_tourist_arrivals_org_country_fk" FOREIGN KEY ("org_id","country_id") REFERENCES "public"."mto_tourist_countries"("org_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mto_categories_org_parent_idx" ON "mto_categories" USING btree ("org_id","parent_id");--> statement-breakpoint
CREATE INDEX "mto_categories_org_created_idx" ON "mto_categories" USING btree ("org_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "mto_event_categories_org_category_idx" ON "mto_event_categories" USING btree ("org_id","category_id");--> statement-breakpoint
CREATE INDEX "mto_events_org_start_idx" ON "mto_events" USING btree ("org_id","start_date" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "mto_events_org_branch_idx" ON "mto_events" USING btree ("org_id","branch_association_id");--> statement-breakpoint
CREATE INDEX "mto_job_offers_org_created_idx" ON "mto_job_offers" USING btree ("org_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "mto_job_offers_org_slug_key" ON "mto_job_offers" USING btree ("org_id","slug");--> statement-breakpoint
CREATE INDEX "mto_partners_org_created_idx" ON "mto_partners" USING btree ("org_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "mto_tourist_arrivals_org_date_country_key" ON "mto_tourist_arrivals" USING btree ("org_id","date","country_id");--> statement-breakpoint
CREATE INDEX "mto_tourist_arrivals_org_country_idx" ON "mto_tourist_arrivals" USING btree ("org_id","country_id");--> statement-breakpoint
CREATE INDEX "mto_tourist_arrivals_org_date_idx" ON "mto_tourist_arrivals" USING btree ("org_id","date" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "mto_tourist_countries_org_name_key" ON "mto_tourist_countries" USING btree ("org_id",lower("name"));--> statement-breakpoint
CREATE INDEX "mto_tourist_countries_org_order_name_idx" ON "mto_tourist_countries" USING btree ("org_id","order","name","id");--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_categories');
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_event_categories');
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_events');
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_job_offers');
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_partners');
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_tourist_arrivals');
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_tourist_countries');
