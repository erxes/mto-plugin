ALTER TABLE "mto_website_registrations" ADD COLUMN "custom_fields" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
CREATE VIEW "mto_registration_fields" AS
SELECT
  r."org_id",
  r."id",
  r."membership_type_id" AS "membership_type",
  r."status",
  r."company_name",
  r."first_name",
  r."last_name",
  r."created_at",
  r."custom_fields"
FROM "mto_website_registrations" r;
--> statement-breakpoint
GRANT SELECT ON "mto_registration_fields" TO erxes_core_reader;
