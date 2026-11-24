CREATE TABLE "mto_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"instance_id" text DEFAULT '' NOT NULL,
	"ceo_user_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"registration_fees" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "mto_settings_org_id_key" UNIQUE("org_id")
);
--> statement-breakpoint
CREATE TABLE "mto_registration_reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"admin_approved_at" timestamp with time zone,
	"admin_approved_by" text,
	"ceo_approved_at" timestamp with time zone,
	"ceo_approved_by" text,
	"rejected_at" timestamp with time zone,
	"rejected_by" text,
	"rejection_reason" text,
	"hold_status" text,
	"joining_fee" integer,
	"payment_status" text DEFAULT 'unpaid' NOT NULL,
	"payment_reference" text,
	"paid_at" timestamp with time zone,
	"membership_valid_until" timestamp with time zone,
	"renewal_fee" integer,
	"renewal_reference" text,
	"renewed_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "mto_website_registrations" DROP CONSTRAINT "mto_website_registrations_contact_fkey";
--> statement-breakpoint
DROP INDEX "mto_website_registrations_customer_key";--> statement-breakpoint
ALTER TABLE "mto_branches" ADD COLUMN "manager_user_ids" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "mto_branches" ADD COLUMN "allowed_membership_type_ids" text[];--> statement-breakpoint
ALTER TABLE "mto_website_registrations" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "mto_website_registrations" ADD COLUMN "archived_contact_id" text;--> statement-breakpoint
CREATE INDEX "mto_registration_reviews_org_idx" ON "mto_registration_reviews" USING btree ("org_id","id");--> statement-breakpoint
ALTER TABLE "mto_website_registrations" ADD CONSTRAINT "mto_website_registrations_contact_fkey" FOREIGN KEY ("org_id","contact_type","contact_id") REFERENCES "public"."mto_contacts"("org_id","contact_type","contact_id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "mto_website_registrations_customer_key" ON "mto_website_registrations" USING btree ("org_id","customer_id") WHERE "mto_website_registrations"."archived_at" is null;
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_settings');
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_registration_reviews');
