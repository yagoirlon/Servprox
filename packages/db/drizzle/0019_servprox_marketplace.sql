-- ServProx additive migration; no existing records are removed.
CREATE TABLE "marketplace_profiles" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
 "org_id" uuid NOT NULL REFERENCES "orgs"("id") ON DELETE CASCADE,
 "display_name" text NOT NULL, "category" text NOT NULL, "city" text NOT NULL,
 "city_key" text NOT NULL, "state" text NOT NULL, "description" text NOT NULL,
 "whatsapp" text DEFAULT '' NOT NULL, "published" boolean DEFAULT false NOT NULL,
 "blocked" boolean DEFAULT false NOT NULL, "created_at" timestamptz DEFAULT now() NOT NULL,
 "updated_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "marketplace_profile_org_uq" ON "marketplace_profiles" ("org_id");
--> statement-breakpoint
CREATE INDEX "marketplace_profile_lookup_idx" ON "marketplace_profiles" ("published","blocked","category","city_key","state");
--> statement-breakpoint
CREATE TABLE "marketplace_leads" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
 "profile_id" uuid NOT NULL REFERENCES "marketplace_profiles"("id") ON DELETE CASCADE,
 "org_id" uuid NOT NULL REFERENCES "orgs"("id") ON DELETE CASCADE,
 "customer_name" text NOT NULL, "contact" text NOT NULL, "message" text NOT NULL,
 "status" text DEFAULT 'new' NOT NULL CHECK ("status" IN ('new','contacted','closed')),
 "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "marketplace_leads_org_idx" ON "marketplace_leads" ("org_id","created_at");
--> statement-breakpoint
CREATE TABLE "marketplace_campaigns" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
 "profile_id" uuid NOT NULL REFERENCES "marketplace_profiles"("id") ON DELETE CASCADE,
 "org_id" uuid NOT NULL REFERENCES "orgs"("id") ON DELETE CASCADE,
 "plan" text NOT NULL, "price_cents" integer NOT NULL CHECK ("price_cents" >= 0),
 "days" integer NOT NULL CHECK ("days" > 0),
 "status" text DEFAULT 'pending' NOT NULL CHECK ("status" IN ('pending','test_active','cancelled')),
 "starts_at" timestamptz, "ends_at" timestamptz,
 "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "marketplace_campaigns_org_idx" ON "marketplace_campaigns" ("org_id","created_at");
