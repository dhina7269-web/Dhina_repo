CREATE TYPE "public"."enquiry_kind" AS ENUM('quote', 'contact', 'job');--> statement-breakpoint
CREATE TYPE "public"."enquiry_source" AS ENUM('website', 'indiamart');--> statement-breakpoint
CREATE TYPE "public"."enquiry_status" AS ENUM('new', 'contacted', 'closed', 'spam');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('admin', 'staff');--> statement-breakpoint
CREATE TABLE "categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(200) NOT NULL,
	"page" varchar(255),
	"description" text,
	"position" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "enquiries" (
	"id" serial PRIMARY KEY NOT NULL,
	"kind" "enquiry_kind" NOT NULL,
	"source" "enquiry_source" DEFAULT 'website' NOT NULL,
	"externalId" varchar(64),
	"name" varchar(160) NOT NULL,
	"email" varchar(320),
	"phone" varchar(40),
	"company" varchar(200),
	"product" varchar(300),
	"position" varchar(200),
	"message" text,
	"fileKey" varchar(200),
	"fileName" varchar(255),
	"fileType" varchar(120),
	"fileSize" integer,
	"status" "enquiry_status" DEFAULT 'new' NOT NULL,
	"notes" text,
	"pageUrl" varchar(500),
	"ip" varchar(64),
	"userAgent" varchar(255),
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "enquiries_externalId_unique" UNIQUE("externalId")
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" serial PRIMARY KEY NOT NULL,
	"categoryId" integer NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"name" varchar(300) NOT NULL,
	"url" varchar(500),
	"price" varchar(40),
	"unit" varchar(40),
	"specs" jsonb NOT NULL,
	"description" jsonb NOT NULL,
	"extraTables" jsonb NOT NULL,
	"additional" jsonb NOT NULL,
	"images" jsonb NOT NULL,
	"youtube" jsonb NOT NULL,
	"brochure" varchar(500),
	"mainImage" varchar(255),
	"hidden" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" serial PRIMARY KEY NOT NULL,
	"tokenHash" varchar(64) NOT NULL,
	"userId" integer NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"expiresAt" timestamp with time zone NOT NULL,
	"lastSeenAt" timestamp with time zone DEFAULT now() NOT NULL,
	"userAgent" varchar(255),
	"ip" varchar(64),
	CONSTRAINT "sessions_tokenHash_unique" UNIQUE("tokenHash")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" varchar(320) NOT NULL,
	"name" varchar(120) NOT NULL,
	"passwordHash" varchar(255) NOT NULL,
	"role" "user_role" DEFAULT 'staff' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"lastSignedIn" timestamp with time zone,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE INDEX "enquiries_created_idx" ON "enquiries" USING btree ("createdAt");--> statement-breakpoint
CREATE INDEX "enquiries_status_idx" ON "enquiries" USING btree ("status");--> statement-breakpoint
CREATE INDEX "enquiries_kind_idx" ON "enquiries" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "products_category_idx" ON "products" USING btree ("categoryId","position");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("userId");