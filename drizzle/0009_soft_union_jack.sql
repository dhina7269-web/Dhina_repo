ALTER TYPE "public"."activity_action" ADD VALUE 'backup';--> statement-breakpoint
ALTER TYPE "public"."activity_entity" ADD VALUE 'system';--> statement-breakpoint
CREATE TABLE "login_tickets" (
	"id" serial PRIMARY KEY NOT NULL,
	"tokenHash" varchar(64) NOT NULL,
	"userId" integer NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expiresAt" timestamp with time zone NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "login_tickets_tokenHash_unique" UNIQUE("tokenHash")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "totpSecret" varchar(64);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "totpEnabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "login_tickets_user_idx" ON "login_tickets" USING btree ("userId");