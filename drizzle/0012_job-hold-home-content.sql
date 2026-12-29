ALTER TABLE "jobs" ADD COLUMN "requirements" jsonb;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "onHold" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "homeContent" jsonb;