ALTER TYPE "public"."activity_entity" ADD VALUE 'content';--> statement-breakpoint
CREATE TABLE "gallery_photos" (
	"id" serial PRIMARY KEY NOT NULL,
	"productId" integer NOT NULL,
	"image" varchar(255) NOT NULL,
	"priceText" varchar(120),
	"visible" boolean DEFAULT true NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hero_slides" (
	"id" serial PRIMARY KEY NOT NULL,
	"image" varchar(255),
	"tone" varchar(10) DEFAULT 'dark' NOT NULL,
	"position" varchar(60),
	"title" varchar(300) NOT NULL,
	"em" varchar(300) DEFAULT '' NOT NULL,
	"subtitle" varchar(500) DEFAULT '' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "home_featured" (
	"id" serial PRIMARY KEY NOT NULL,
	"productId" integer NOT NULL,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "home_image_slots" (
	"key" varchar(60) PRIMARY KEY NOT NULL,
	"image" varchar(255),
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(200) NOT NULL,
	"location" varchar(300),
	"points" jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(160) NOT NULL,
	"place" varchar(200),
	"reviewDate" varchar(40),
	"rating" integer DEFAULT 5 NOT NULL,
	"product" varchar(300),
	"comment" text,
	"reply" text,
	"visible" boolean DEFAULT true NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "site_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"phone" varchar(60),
	"phoneIntl" varchar(60),
	"whatsapp" varchar(60),
	"email" varchar(320),
	"address" jsonb,
	"alertTo" varchar(500),
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "gallery_photos_position_idx" ON "gallery_photos" USING btree ("position");--> statement-breakpoint
CREATE INDEX "hero_slides_order_idx" ON "hero_slides" USING btree ("sortOrder");--> statement-breakpoint
CREATE INDEX "home_featured_position_idx" ON "home_featured" USING btree ("position");--> statement-breakpoint
CREATE INDEX "jobs_position_idx" ON "jobs" USING btree ("position");--> statement-breakpoint
CREATE INDEX "reviews_position_idx" ON "reviews" USING btree ("position");