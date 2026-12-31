CREATE TABLE "backups" (
	"id" serial PRIMARY KEY NOT NULL,
	"userId" integer,
	"startedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"finishedAt" timestamp with time zone,
	"ok" boolean,
	"file" varchar(80),
	"bytes" bigint,
	"files" integer,
	"awayOk" boolean,
	"error" text
);
