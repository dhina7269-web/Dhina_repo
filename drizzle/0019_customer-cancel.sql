ALTER TABLE "enquiries" ADD COLUMN IF NOT EXISTS "cancelledAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "enquiries" ADD COLUMN IF NOT EXISTS "cancelReason" varchar(600);