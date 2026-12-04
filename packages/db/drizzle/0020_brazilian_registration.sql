-- ServProx Fase 1: Brazilian registration (CPF/CNPJ, structured address).
-- Additive only: every new column is nullable, no existing data is changed
-- and no column is removed. The legacy free-text `address` columns stay
-- untouched; new rows compose them from the structured fields.
ALTER TABLE "customers" ADD COLUMN "document_type" text;
--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "document" text;
--> statement-breakpoint
ALTER TABLE "properties" ADD COLUMN "postal_code" text;
--> statement-breakpoint
ALTER TABLE "properties" ADD COLUMN "street" text;
--> statement-breakpoint
ALTER TABLE "properties" ADD COLUMN "number" text;
--> statement-breakpoint
ALTER TABLE "properties" ADD COLUMN "complement" text;
--> statement-breakpoint
ALTER TABLE "properties" ADD COLUMN "neighborhood" text;
--> statement-breakpoint
ALTER TABLE "properties" ADD COLUMN "city" text;
--> statement-breakpoint
ALTER TABLE "properties" ADD COLUMN "state" text;
--> statement-breakpoint
ALTER TABLE "orgs" ADD COLUMN "document" text;
--> statement-breakpoint
ALTER TABLE "orgs" ADD COLUMN "postal_code" text;
--> statement-breakpoint
ALTER TABLE "orgs" ADD COLUMN "street" text;
--> statement-breakpoint
ALTER TABLE "orgs" ADD COLUMN "number" text;
--> statement-breakpoint
ALTER TABLE "orgs" ADD COLUMN "complement" text;
--> statement-breakpoint
ALTER TABLE "orgs" ADD COLUMN "neighborhood" text;
--> statement-breakpoint
ALTER TABLE "orgs" ADD COLUMN "city" text;
--> statement-breakpoint
ALTER TABLE "orgs" ADD COLUMN "state" text;
