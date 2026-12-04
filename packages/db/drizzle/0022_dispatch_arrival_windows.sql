-- ServProx Fase 4A: Dispatch (janela de chegada + registro de reatribuição).
-- Additive only: two nullable columns on appointments and one new table.
-- No existing data is changed and no column is removed.
ALTER TABLE "appointments" ADD COLUMN "arrival_window_start" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "arrival_window_end" timestamp with time zone;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "appointment_reassignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"org_id" uuid NOT NULL,
	"job_id" uuid NOT NULL,
	"appointment_id" uuid,
	"previous_technician_id" uuid,
	"new_technician_id" uuid,
	"reassigned_by_id" uuid,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "appointment_reassignments" ADD CONSTRAINT "appointment_reassignments_org_id_orgs_id_fk" FOREIGN KEY ("org_id") REFERENCES "orgs"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "appointment_reassignments" ADD CONSTRAINT "appointment_reassignments_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "appointment_reassignments" ADD CONSTRAINT "appointment_reassignments_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "appointment_reassignments" ADD CONSTRAINT "appointment_reassignments_previous_technician_id_users_id_fk" FOREIGN KEY ("previous_technician_id") REFERENCES "users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "appointment_reassignments" ADD CONSTRAINT "appointment_reassignments_new_technician_id_users_id_fk" FOREIGN KEY ("new_technician_id") REFERENCES "users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "appointment_reassignments" ADD CONSTRAINT "appointment_reassignments_reassigned_by_id_users_id_fk" FOREIGN KEY ("reassigned_by_id") REFERENCES "users"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "appointment_reassignments_org_job_idx" ON "appointment_reassignments" ("org_id","job_id","created_at");
--> statement-breakpoint
CREATE INDEX "appointment_reassignments_org_appointment_idx" ON "appointment_reassignments" ("org_id","appointment_id","created_at");
