ALTER TABLE "users" ADD COLUMN "email_verified_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "email_verification_hash" text;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "email_verification_expires_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "password_reset_hash" text;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "password_reset_expires_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "marketplace_consumers" ADD COLUMN "email_verified_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "marketplace_consumers" ADD COLUMN "email_verification_hash" text;
--> statement-breakpoint
ALTER TABLE "marketplace_consumers" ADD COLUMN "email_verification_expires_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "marketplace_consumers" ADD COLUMN "password_reset_hash" text;
--> statement-breakpoint
ALTER TABLE "marketplace_consumers" ADD COLUMN "password_reset_expires_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "session_version" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX "users_verification_token_uq" ON "users" ("email_verification_hash");
--> statement-breakpoint
CREATE UNIQUE INDEX "users_reset_token_uq" ON "users" ("password_reset_hash");
--> statement-breakpoint
CREATE UNIQUE INDEX "consumer_verification_token_uq" ON "marketplace_consumers" ("email_verification_hash");
--> statement-breakpoint
CREATE UNIQUE INDEX "consumer_reset_token_uq" ON "marketplace_consumers" ("password_reset_hash");

