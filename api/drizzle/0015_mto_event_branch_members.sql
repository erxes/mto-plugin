ALTER TABLE "mto_events" DROP CONSTRAINT "mto_events_visibility_branch_check";
--> statement-breakpoint
ALTER TABLE "mto_events" NO FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "mto_event_branches" NO FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
INSERT INTO "mto_event_branches" ("org_id", "event_id", "branch_id")
SELECT "org_id", "id", "branch_association_id" FROM "mto_events"
WHERE "visibility" = 'branch_members' AND "branch_association_id" IS NOT NULL
ON CONFLICT DO NOTHING;
--> statement-breakpoint
UPDATE "mto_events" SET "visibility" = 'branch_members' WHERE "visibility" = 'private';
--> statement-breakpoint
ALTER TABLE "mto_event_branches" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "mto_events" FORCE ROW LEVEL SECURITY;
