CREATE TABLE "mto_customer_account_sessions" (
	"org_id" text NOT NULL,
	"customer_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"proof_session_id" text,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "mto_customer_account_sessions_pkey" PRIMARY KEY("org_id","token_hash")
);
--> statement-breakpoint
CREATE TABLE "mto_customer_accounts" (
	"org_id" text NOT NULL,
	"customer_id" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	CONSTRAINT "mto_customer_accounts_pkey" PRIMARY KEY("org_id","customer_id")
);
--> statement-breakpoint
CREATE TABLE "mto_customer_login_attempts" (
	"org_id" text NOT NULL,
	"email_hash" text NOT NULL,
	"attempts" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "mto_customer_login_attempts_pkey" PRIMARY KEY("org_id","email_hash")
);
--> statement-breakpoint
CREATE TABLE "mto_website_registrations" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"customer_id" text NOT NULL,
	"contact_type" text NOT NULL,
	"membership_type_id" text NOT NULL,
	"contact_id" text,
	"company_name" text,
	"first_name" text,
	"last_name" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"answers" jsonb,
	"branch_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"file_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "mto_customer_account_sessions" ADD CONSTRAINT "mto_customer_account_sessions_account_fk" FOREIGN KEY ("org_id","customer_id") REFERENCES "public"."mto_customer_accounts"("org_id","customer_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mto_website_registrations" ADD CONSTRAINT "mto_website_registrations_contact_fkey" FOREIGN KEY ("org_id","contact_type","contact_id") REFERENCES "public"."mto_contacts"("org_id","contact_type","contact_id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "mto_customer_account_sessions_proof_key" ON "mto_customer_account_sessions" USING btree ("org_id","proof_session_id");--> statement-breakpoint
CREATE INDEX "mto_customer_account_sessions_customer_idx" ON "mto_customer_account_sessions" USING btree ("org_id","customer_id");--> statement-breakpoint
CREATE INDEX "mto_customer_account_sessions_expires_idx" ON "mto_customer_account_sessions" USING btree ("org_id","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "mto_customer_accounts_email_key" ON "mto_customer_accounts" USING btree ("org_id","email");--> statement-breakpoint
CREATE INDEX "mto_customer_login_attempts_expires_idx" ON "mto_customer_login_attempts" USING btree ("org_id","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "mto_website_registrations_customer_key" ON "mto_website_registrations" USING btree ("org_id","customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mto_website_registrations_contact_key" ON "mto_website_registrations" USING btree ("org_id","contact_type","contact_id");
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_customer_accounts');
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_customer_account_sessions');
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_customer_login_attempts');
--> statement-breakpoint
SELECT core_enable_tenant_rls('mto_website_registrations');
