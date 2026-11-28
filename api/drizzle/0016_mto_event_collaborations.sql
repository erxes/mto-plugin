CREATE TABLE "mto_event_collaborations" (
	"org_id" text NOT NULL,
	"event_id" text NOT NULL,
	"registration_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mto_event_collaborations_pkey" PRIMARY KEY("org_id","event_id","registration_id")
);
--> statement-breakpoint
ALTER TABLE "mto_event_collaborations" ADD CONSTRAINT "mto_event_collaborations_org_event_fk" FOREIGN KEY ("org_id","event_id") REFERENCES "public"."mto_events"("org_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mto_event_collaborations_org_registration_idx" ON "mto_event_collaborations" USING btree ("org_id","registration_id");
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_event_collaborations');