-- Safe to run where parts of it exist already: these changes were first made on
-- vishnu-dev as other 0013 and 0014 files, whose databases also skip develop's 0013.
ALTER TABLE "enquiries" ADD COLUMN IF NOT EXISTS "emailVerified" boolean;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "customerOptions" jsonb;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "inbound_emails" (
	"id" serial PRIMARY KEY NOT NULL,
	"enquiryId" integer NOT NULL,
	"messageId" varchar(500) NOT NULL,
	"fromAddress" varchar(320) NOT NULL,
	"fromName" varchar(200),
	"subject" varchar(300) NOT NULL,
	"body" text NOT NULL,
	"files" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"automatic" boolean DEFAULT false NOT NULL,
	"receivedAt" timestamp with time zone NOT NULL,
	"seenAt" timestamp with time zone,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "inbound_emails_messageId_unique" UNIQUE("messageId")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "mail_sync" (
	"id" integer PRIMARY KEY NOT NULL,
	"mailbox" varchar(400) NOT NULL,
	"uidValidity" varchar(40),
	"lastUid" bigint DEFAULT 0 NOT NULL,
	"lastOkAt" timestamp with time zone,
	"error" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "reply_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(120) NOT NULL,
	"body" text NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "email_log" ADD COLUMN IF NOT EXISTS "messageId" varchar(500);--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "hsn" varchar(8);--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN IF NOT EXISTS "customerGstin" varchar(15);--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN IF NOT EXISTS "copiedFromId" integer;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN IF NOT EXISTS "lastReminderAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN IF NOT EXISTS "acceptedAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN IF NOT EXISTS "acceptedBy" varchar(160);--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN IF NOT EXISTS "acceptedPo" varchar(80);--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN IF NOT EXISTS "acceptedNote" varchar(1000);--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN IF NOT EXISTS "quoteDetails" jsonb;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "inbound_emails_enquiry_idx" ON "inbound_emails" USING btree ("enquiryId");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "email_log_message_idx" ON "email_log" USING btree ("messageId");--> statement-breakpoint
INSERT INTO "reply_templates" ("title", "body")
SELECT t."title", t."body" FROM (VALUES
('Quotation is being prepared', E'Dear {name},\n\nThank you for your enquiry about {product}. We are preparing your quotation and will email it to you shortly.\n\nRegards,\nOPRL Biosciences'),
('Need more details', E'Dear {name},\n\nThank you for your enquiry about {product}. To prepare the right quotation, please tell us:\n\n1. The quantity you need\n2. The delivery address with PIN code\n3. Your GSTIN, if you have one\n\nRegards,\nOPRL Biosciences'),
('Out of stock', E'Dear {name},\n\nThank you for your interest in {product}. It is out of stock at the moment. Shall we let you know when it is available again, or suggest a similar product?\n\nRegards,\nOPRL Biosciences'),
('We tried to call you', E'Dear {name},\n\nWe tried to call you about your enquiry for {product} but could not reach you. Please tell us a good time to call, or reply to this email.\n\nRegards,\nOPRL Biosciences')
) AS t("title", "body")
WHERE NOT EXISTS (SELECT 1 FROM "reply_templates");
