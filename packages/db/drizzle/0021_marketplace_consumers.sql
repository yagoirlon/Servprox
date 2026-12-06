CREATE TABLE "marketplace_consumers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "email" text NOT NULL,
  "password_hash" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "marketplace_consumers_email_uq" ON "marketplace_consumers" ("email");
--> statement-breakpoint
CREATE TABLE "marketplace_consumer_sessions" (
  "token_hash" text PRIMARY KEY NOT NULL,
  "consumer_id" uuid NOT NULL REFERENCES "marketplace_consumers" ("id") ON DELETE CASCADE,
  "expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "marketplace_consumer_sessions_consumer_idx" ON "marketplace_consumer_sessions" ("consumer_id");
--> statement-breakpoint
ALTER TABLE "marketplace_leads" ADD COLUMN "consumer_id" uuid REFERENCES "marketplace_consumers" ("id") ON DELETE SET NULL;
--> statement-breakpoint
CREATE INDEX "marketplace_leads_consumer_idx" ON "marketplace_leads" ("consumer_id", "created_at");
