CREATE TABLE "phone_checks" (
	"id" serial PRIMARY KEY NOT NULL,
	"userId" integer NOT NULL,
	"phone" varchar(20) NOT NULL,
	"codeHash" varchar(64) NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expiresAt" timestamp with time zone NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "phone_checks_userId_unique" UNIQUE("userId")
);
--> statement-breakpoint
ALTER TABLE "login_tickets" ADD COLUMN "smsCodeHash" varchar(64);--> statement-breakpoint
ALTER TABLE "login_tickets" ADD COLUMN "smsSentAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "login_tickets" ADD COLUMN "smsSends" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "phone" varchar(20);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "smsTwoFactor" boolean DEFAULT false NOT NULL;