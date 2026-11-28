CREATE TABLE "mto_event_branches" (
	"org_id" text NOT NULL,
	"event_id" text NOT NULL,
	"branch_id" text NOT NULL,
	"collaborating_at" timestamp with time zone,
	CONSTRAINT "mto_event_branches_pkey" PRIMARY KEY("org_id","event_id","branch_id")
);
--> statement-breakpoint
ALTER TABLE "mto_event_branches" ADD CONSTRAINT "mto_event_branches_org_event_fk" FOREIGN KEY ("org_id","event_id") REFERENCES "public"."mto_events"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mto_event_branches" ADD CONSTRAINT "mto_event_branches_org_branch_fk" FOREIGN KEY ("org_id","branch_id") REFERENCES "public"."mto_branches"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mto_event_branches_org_branch_idx" ON "mto_event_branches" USING btree ("org_id","branch_id");
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_event_branches');
