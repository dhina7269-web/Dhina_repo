CREATE TABLE "reply_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(120) NOT NULL,
	"body" text NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "hsn" varchar(8);--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "customerGstin" varchar(15);--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "copiedFromId" integer;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "lastReminderAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "acceptedAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "acceptedBy" varchar(160);--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "acceptedPo" varchar(80);--> statement-breakpoint
ALTER TABLE "quotes" ADD COLUMN "acceptedNote" varchar(1000);--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "quoteDetails" jsonb;--> statement-breakpoint
INSERT INTO "reply_templates" ("title", "body") VALUES
('Quotation is being prepared', E'Dear {name},\n\nThank you for your enquiry about {product}. We are preparing your quotation and will email it to you shortly.\n\nRegards,\nOPRL Biosciences'),
('Need more details', E'Dear {name},\n\nThank you for your enquiry about {product}. To prepare the right quotation, please tell us:\n\n1. The quantity you need\n2. The delivery address with PIN code\n3. Your GSTIN, if you have one\n\nRegards,\nOPRL Biosciences'),
('Out of stock', E'Dear {name},\n\nThank you for your interest in {product}. It is out of stock at the moment. Shall we let you know when it is available again, or suggest a similar product?\n\nRegards,\nOPRL Biosciences'),
('We tried to call you', E'Dear {name},\n\nWe tried to call you about your enquiry for {product} but could not reach you. Please tell us a good time to call, or reply to this email.\n\nRegards,\nOPRL Biosciences');
