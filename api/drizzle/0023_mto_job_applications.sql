CREATE TABLE "mto_job_applications" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"job_offer_id" text NOT NULL,
	"customer_id" text NOT NULL,
	"registration_id" text NOT NULL,
	"name" text NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"file_ids" text[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "mto_job_offers" ADD COLUMN "branch_id" text;--> statement-breakpoint
ALTER TABLE "mto_job_offers" ADD COLUMN "company_id" text;--> statement-breakpoint
ALTER TABLE "mto_job_applications" ADD CONSTRAINT "mto_job_applications_job_offer_fk" FOREIGN KEY ("job_offer_id") REFERENCES "public"."mto_job_offers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "mto_job_applications_offer_customer_key" ON "mto_job_applications" USING btree ("org_id","job_offer_id","customer_id");--> statement-breakpoint
CREATE INDEX "mto_job_applications_org_offer_created_idx" ON "mto_job_applications" USING btree ("org_id","job_offer_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "mto_job_offers_org_branch_idx" ON "mto_job_offers" USING btree ("org_id","branch_id");--> statement-breakpoint
CREATE INDEX "mto_job_offers_org_company_idx" ON "mto_job_offers" USING btree ("org_id","company_id");--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_job_applications');
