CREATE TABLE "site_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"type" varchar(12) NOT NULL,
	"visitor" varchar(22) NOT NULL,
	"path" varchar(300) NOT NULL,
	"source" varchar(60),
	"device" varchar(10) NOT NULL,
	"place" varchar(60),
	"term" varchar(100),
	"results" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "site_events_created_idx" ON "site_events" USING btree ("createdAt");