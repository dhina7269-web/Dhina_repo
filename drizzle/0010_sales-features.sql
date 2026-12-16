CREATE TYPE "public"."quote_status" AS ENUM('draft', 'sent', 'accepted', 'lost');--> statement-breakpoint
ALTER TYPE "public"."activity_entity" ADD VALUE 'quote';--> statement-breakpoint
CREATE TABLE "product_price_history" (
	"id" serial PRIMARY KEY NOT NULL,
	"productId" integer NOT NULL,
	"oldPrice" varchar(40),
	"newPrice" varchar(40),
	"oldUnit" varchar(40),
	"newUnit" varchar(40),
	"source" varchar(20) NOT NULL,
	"userId" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quotes" (
	"id" serial PRIMARY KEY NOT NULL,
	"enquiryId" integer,
	"customerName" varchar(160) NOT NULL,
	"customerEmail" varchar(320),
	"customerPhone" varchar(40),
	"customerCompany" varchar(200),
	"items" jsonb NOT NULL,
	"gstPct" numeric(5, 2) DEFAULT '18' NOT NULL,
	"notes" text,
	"validUntil" timestamp with time zone,
	"status" "quote_status" DEFAULT 'draft' NOT NULL,
	"sentAt" timestamp with time zone,
	"createdBy" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "availability" varchar(20);--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "announcement" varchar(300);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "digestEmails" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE INDEX "price_history_product_idx" ON "product_price_history" USING btree ("productId","createdAt");--> statement-breakpoint
CREATE INDEX "quotes_enquiry_idx" ON "quotes" USING btree ("enquiryId");--> statement-breakpoint
CREATE INDEX "quotes_created_idx" ON "quotes" USING btree ("createdAt");