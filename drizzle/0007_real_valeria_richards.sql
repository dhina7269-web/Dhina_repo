CREATE TABLE "email_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" varchar(30) NOT NULL,
	"enquiryId" integer,
	"toAddress" varchar(320) NOT NULL,
	"subject" varchar(300) NOT NULL,
	"body" text,
	"userId" integer,
	"ok" boolean NOT NULL,
	"error" text,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "seoTitle" varchar(300);--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "seoDescription" varchar(500);--> statement-breakpoint
CREATE INDEX "email_log_created_idx" ON "email_log" USING btree ("createdAt");--> statement-breakpoint
CREATE INDEX "email_log_enquiry_idx" ON "email_log" USING btree ("enquiryId");