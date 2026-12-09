ALTER TABLE "mto_website_registrations" ADD COLUMN "renewal_answers" jsonb;--> statement-breakpoint
ALTER TABLE "mto_website_registrations" ADD COLUMN "renewal_for" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "mto_website_registrations" ADD COLUMN "renewal_submitted_at" timestamp with time zone;