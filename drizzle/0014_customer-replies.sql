CREATE TABLE "inbound_emails" (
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
CREATE TABLE "mail_sync" (
	"id" integer PRIMARY KEY NOT NULL,
	"mailbox" varchar(400) NOT NULL,
	"uidValidity" varchar(40),
	"lastUid" bigint DEFAULT 0 NOT NULL,
	"lastOkAt" timestamp with time zone,
	"error" text
);
--> statement-breakpoint
ALTER TABLE "email_log" ADD COLUMN "messageId" varchar(500);--> statement-breakpoint
CREATE INDEX "inbound_emails_enquiry_idx" ON "inbound_emails" USING btree ("enquiryId");--> statement-breakpoint
CREATE INDEX "email_log_message_idx" ON "email_log" USING btree ("messageId");