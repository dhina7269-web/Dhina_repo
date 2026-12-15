CREATE TABLE "publishes" (
	"id" serial PRIMARY KEY NOT NULL,
	"userId" integer NOT NULL,
	"status" varchar(20) NOT NULL,
	"productCount" integer,
	"error" text,
	"snapshot" jsonb,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"finishedAt" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "publishes_createdAt_idx" ON "publishes" USING btree ("createdAt");