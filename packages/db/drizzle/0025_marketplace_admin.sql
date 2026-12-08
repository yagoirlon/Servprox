CREATE TABLE "marketplace_admin_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "actor_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "target_id" uuid NOT NULL,
  "target_type" text NOT NULL,
  "action" text NOT NULL,
  "previous_state" text NOT NULL,
  "next_state" text NOT NULL,
  "reason" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "marketplace_admin_events_created_idx" ON "marketplace_admin_events" ("created_at","id");
