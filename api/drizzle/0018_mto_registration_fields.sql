ALTER TABLE "mto_website_registrations" ADD COLUMN "custom_fields" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
CREATE VIEW "mto_tour_operator_fields" AS
SELECT
  r."org_id",
  r."id",
  r."status",
  r."company_name",
  r."first_name",
  r."last_name",
  r."created_at",
  r."custom_fields"
FROM "mto_website_registrations" r
WHERE r."membership_type_id" = 'tour_operator';
--> statement-breakpoint
GRANT SELECT ON "mto_tour_operator_fields" TO erxes_core_reader;--> statement-breakpoint
CREATE VIEW "mto_tourist_camp_fields" AS
SELECT
  r."org_id",
  r."id",
  r."status",
  r."company_name",
  r."first_name",
  r."last_name",
  r."created_at",
  r."custom_fields"
FROM "mto_website_registrations" r
WHERE r."membership_type_id" = 'tourist_camp';
--> statement-breakpoint
GRANT SELECT ON "mto_tourist_camp_fields" TO erxes_core_reader;--> statement-breakpoint
CREATE VIEW "mto_hotel_fields" AS
SELECT
  r."org_id",
  r."id",
  r."status",
  r."company_name",
  r."first_name",
  r."last_name",
  r."created_at",
  r."custom_fields"
FROM "mto_website_registrations" r
WHERE r."membership_type_id" = 'hotel';
--> statement-breakpoint
GRANT SELECT ON "mto_hotel_fields" TO erxes_core_reader;--> statement-breakpoint
CREATE VIEW "mto_local_community_fields" AS
SELECT
  r."org_id",
  r."id",
  r."status",
  r."company_name",
  r."first_name",
  r."last_name",
  r."created_at",
  r."custom_fields"
FROM "mto_website_registrations" r
WHERE r."membership_type_id" = 'local_community';
--> statement-breakpoint
GRANT SELECT ON "mto_local_community_fields" TO erxes_core_reader;--> statement-breakpoint
CREATE VIEW "mto_travel_agent_fields" AS
SELECT
  r."org_id",
  r."id",
  r."status",
  r."company_name",
  r."first_name",
  r."last_name",
  r."created_at",
  r."custom_fields"
FROM "mto_website_registrations" r
WHERE r."membership_type_id" = 'travel_agent';
--> statement-breakpoint
GRANT SELECT ON "mto_travel_agent_fields" TO erxes_core_reader;--> statement-breakpoint
CREATE VIEW "mto_tourism_service_org_fields" AS
SELECT
  r."org_id",
  r."id",
  r."status",
  r."company_name",
  r."first_name",
  r."last_name",
  r."created_at",
  r."custom_fields"
FROM "mto_website_registrations" r
WHERE r."membership_type_id" = 'tourism_service_org';
--> statement-breakpoint
GRANT SELECT ON "mto_tourism_service_org_fields" TO erxes_core_reader;--> statement-breakpoint
CREATE VIEW "mto_tour_guide_fields" AS
SELECT
  r."org_id",
  r."id",
  r."status",
  r."company_name",
  r."first_name",
  r."last_name",
  r."created_at",
  r."custom_fields"
FROM "mto_website_registrations" r
WHERE r."membership_type_id" = 'tour_guide';
--> statement-breakpoint
GRANT SELECT ON "mto_tour_guide_fields" TO erxes_core_reader;--> statement-breakpoint
CREATE VIEW "mto_teacher_fields" AS
SELECT
  r."org_id",
  r."id",
  r."status",
  r."company_name",
  r."first_name",
  r."last_name",
  r."created_at",
  r."custom_fields"
FROM "mto_website_registrations" r
WHERE r."membership_type_id" = 'teacher';
--> statement-breakpoint
GRANT SELECT ON "mto_teacher_fields" TO erxes_core_reader;--> statement-breakpoint
CREATE VIEW "mto_tourist_transport_driver_fields" AS
SELECT
  r."org_id",
  r."id",
  r."status",
  r."company_name",
  r."first_name",
  r."last_name",
  r."created_at",
  r."custom_fields"
FROM "mto_website_registrations" r
WHERE r."membership_type_id" = 'tourist_transport_driver';
--> statement-breakpoint
GRANT SELECT ON "mto_tourist_transport_driver_fields" TO erxes_core_reader;
