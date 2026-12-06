ALTER TABLE "photos" ADD COLUMN "shared_with_customer" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
CREATE TABLE "marketplace_messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "lead_id" uuid NOT NULL REFERENCES "marketplace_leads" ("id") ON DELETE CASCADE,
  "org_id" uuid NOT NULL REFERENCES "orgs" ("id") ON DELETE CASCADE,
  "sender" text NOT NULL CHECK ("sender" IN ('provider','customer')),
  "body" text NOT NULL CHECK (length("body") BETWEEN 1 AND 2000),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "marketplace_messages_conversation_idx" ON "marketplace_messages" ("org_id","lead_id","created_at");
