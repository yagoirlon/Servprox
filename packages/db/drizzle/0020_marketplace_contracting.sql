-- Additive marketplace contracting workflow.
ALTER TABLE marketplace_leads ADD COLUMN proposal_title text, ADD COLUMN proposal_description text, ADD COLUMN proposal_cents integer CHECK (proposal_cents > 0), ADD COLUMN proposal_date text, ADD COLUMN tracking_hash text, ADD COLUMN tracking_expires_at timestamptz, ADD COLUMN job_id uuid REFERENCES jobs(id) ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE marketplace_leads DROP CONSTRAINT marketplace_leads_status_check;
--> statement-breakpoint
ALTER TABLE marketplace_leads ADD CONSTRAINT marketplace_leads_status_check CHECK (status IN ('new','contacted','closed','quoted','approved','declined'));
--> statement-breakpoint
CREATE UNIQUE INDEX marketplace_leads_tracking_uq ON marketplace_leads(tracking_hash);
