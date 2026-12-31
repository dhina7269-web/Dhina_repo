ALTER TABLE "enquiries" ADD COLUMN "cancelledAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "enquiries" ADD COLUMN "cancelReason" varchar(600);