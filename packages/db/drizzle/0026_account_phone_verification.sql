ALTER TABLE "users"
  ADD COLUMN "phone_number" text,
  ADD COLUMN "phone_verified_at" timestamp with time zone,
  ADD COLUMN "pending_phone" text,
  ADD COLUMN "phone_verification_sid" text,
  ADD COLUMN "phone_verification_request_id" text,
  ADD COLUMN "phone_verification_requested_at" timestamp with time zone,
  ADD COLUMN "phone_verification_expires_at" timestamp with time zone,
  ADD COLUMN "phone_verification_attempts" integer DEFAULT 0 NOT NULL,
  ADD COLUMN "phone_send_window_at" timestamp with time zone,
  ADD COLUMN "phone_send_count" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "marketplace_consumers"
  ADD COLUMN "phone_number" text,
  ADD COLUMN "phone_verified_at" timestamp with time zone,
  ADD COLUMN "pending_phone" text,
  ADD COLUMN "phone_verification_sid" text,
  ADD COLUMN "phone_verification_request_id" text,
  ADD COLUMN "phone_verification_requested_at" timestamp with time zone,
  ADD COLUMN "phone_verification_expires_at" timestamp with time zone,
  ADD COLUMN "phone_verification_attempts" integer DEFAULT 0 NOT NULL,
  ADD COLUMN "phone_send_window_at" timestamp with time zone,
  ADD COLUMN "phone_send_count" integer DEFAULT 0 NOT NULL;
