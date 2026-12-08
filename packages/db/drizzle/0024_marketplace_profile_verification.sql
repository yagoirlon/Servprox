CREATE TYPE "marketplace_verification_status" AS ENUM ('unverified', 'pending', 'approved', 'rejected', 'revoked');
--> statement-breakpoint
ALTER TABLE "marketplace_profiles" ADD COLUMN "verification_status" "marketplace_verification_status" DEFAULT 'unverified' NOT NULL;
--> statement-breakpoint
ALTER TABLE "marketplace_profiles" ADD COLUMN "verification_revision" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "marketplace_profiles" ADD COLUMN "verification_requested_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "marketplace_profiles" ADD COLUMN "verification_reviewed_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "marketplace_profiles" ADD COLUMN "verification_reason" text;
--> statement-breakpoint
CREATE INDEX "marketplace_profile_verification_idx" ON "marketplace_profiles" ("verification_status", "verification_requested_at");
--> statement-breakpoint
CREATE TABLE "marketplace_verification_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "profile_id" uuid NOT NULL REFERENCES "marketplace_profiles"("id") ON DELETE CASCADE,
  "actor_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "from_status" "marketplace_verification_status" NOT NULL,
  "to_status" "marketplace_verification_status" NOT NULL,
  "action" text NOT NULL,
  "revision" integer NOT NULL,
  "reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "marketplace_verification_events_profile_idx" ON "marketplace_verification_events" ("profile_id", "created_at");
