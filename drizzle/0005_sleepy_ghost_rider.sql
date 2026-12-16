ALTER TABLE "enquiries" ADD COLUMN "assignedTo" integer;--> statement-breakpoint
ALTER TABLE "enquiries" ADD COLUMN "followUpDate" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "enquiries_assignedTo_idx" ON "enquiries" USING btree ("assignedTo");--> statement-breakpoint
CREATE INDEX "enquiries_followUpDate_idx" ON "enquiries" USING btree ("followUpDate");