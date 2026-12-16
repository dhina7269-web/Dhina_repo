CREATE TYPE "public"."activity_action" AS ENUM('created', 'updated', 'deleted', 'status_changed', 'published', 'rollback', 'login', 'password_reset');--> statement-breakpoint
CREATE TYPE "public"."activity_entity" AS ENUM('product', 'enquiry', 'user', 'category', 'publish');--> statement-breakpoint
CREATE TABLE "activity_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"action" "activity_action" NOT NULL,
	"entityType" "activity_entity" NOT NULL,
	"entityId" integer NOT NULL,
	"userId" integer NOT NULL,
	"changes" jsonb,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "activity_log_entity_idx" ON "activity_log" USING btree ("entityType","entityId");--> statement-breakpoint
CREATE INDEX "activity_log_user_idx" ON "activity_log" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "activity_log_created_idx" ON "activity_log" USING btree ("createdAt");