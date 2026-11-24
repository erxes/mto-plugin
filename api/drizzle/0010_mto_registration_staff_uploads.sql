CREATE TABLE "mto_registration_staff_uploads" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"user_id" text NOT NULL,
	"purpose" text NOT NULL,
	"target_id" text NOT NULL,
	"contact_type" text,
	"file_id" text,
	"content_type" text NOT NULL,
	"profile_image" text NOT NULL,
	"ready_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "mto_registration_staff_uploads_file_key" UNIQUE("org_id","file_id")
);
--> statement-breakpoint
CREATE INDEX "mto_registration_staff_uploads_expiry_idx" ON "mto_registration_staff_uploads" USING btree ("org_id","expires_at","id");--> statement-breakpoint
CREATE INDEX "mto_registration_staff_uploads_user_idx" ON "mto_registration_staff_uploads" USING btree ("org_id","user_id","expires_at");
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_registration_staff_uploads');
