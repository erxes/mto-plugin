ALTER TABLE "mto_contact_links" ADD COLUMN "expected_org_id" text;--> statement-breakpoint
ALTER TABLE "mto_contact_links" ADD COLUMN "partner_org_id" text;--> statement-breakpoint
ALTER TABLE "mto_contact_links" ADD COLUMN "workspace_url" text;--> statement-breakpoint
ALTER TABLE "mto_contact_links" ADD COLUMN "code_secret_id" text;--> statement-breakpoint
ALTER TABLE "mto_contact_links" ADD COLUMN "provision_state" text;--> statement-breakpoint
ALTER TABLE "mto_contact_links" ADD COLUMN "provision_error" text;--> statement-breakpoint
ALTER TABLE "mto_contact_links" ADD COLUMN "provision_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "mto_settings" ADD COLUMN "partner_api_url" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "mto_settings" ADD COLUMN "partner_key_secret_id" text;--> statement-breakpoint
ALTER TABLE "mto_settings" ADD COLUMN "pms_api_url" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "mto_settings" ADD COLUMN "tms_api_url" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "mto_settings" ADD COLUMN "website_url" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "mto_settings" ADD COLUMN "workspace_systems" jsonb DEFAULT '{}'::jsonb NOT NULL;