ALTER TABLE "enquiries" ADD COLUMN "seenAt" timestamp with time zone;--> statement-breakpoint
-- Enquiries already handled before this column existed count as seen.
UPDATE "enquiries" SET "seenAt" = "updatedAt" WHERE "status" <> 'new';
