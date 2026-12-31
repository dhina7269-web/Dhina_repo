ALTER TYPE "public"."activity_entity" ADD VALUE 'order';--> statement-breakpoint
CREATE TABLE "order_payments" (
	"id" serial PRIMARY KEY NOT NULL,
	"orderId" integer NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"receivedOn" date NOT NULL,
	"method" varchar(40) NOT NULL,
	"reference" varchar(120),
	"createdBy" integer NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" serial PRIMARY KEY NOT NULL,
	"quoteId" integer NOT NULL,
	"status" varchar(20) DEFAULT 'confirmed' NOT NULL,
	"total" numeric(14, 2) NOT NULL,
	"poNumber" varchar(80),
	"address" varchar(1000),
	"expectedOn" date,
	"courier" varchar(120),
	"trackingNo" varchar(120),
	"trackingUrl" varchar(500),
	"notes" text,
	"packedAt" timestamp with time zone,
	"dispatchedAt" timestamp with time zone,
	"deliveredAt" timestamp with time zone,
	"cancelledAt" timestamp with time zone,
	"createdBy" integer,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_quoteId_unique" UNIQUE("quoteId")
);
--> statement-breakpoint
ALTER TABLE "order_payments" ADD CONSTRAINT "order_payments_orderId_orders_id_fk" FOREIGN KEY ("orderId") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_quoteId_quotes_id_fk" FOREIGN KEY ("quoteId") REFERENCES "public"."quotes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_payments_order_idx" ON "order_payments" USING btree ("orderId");--> statement-breakpoint
CREATE INDEX "orders_status_idx" ON "orders" USING btree ("status");--> statement-breakpoint
-- Quotes accepted before orders existed get theirs now, dated when they were accepted.
INSERT INTO "orders" ("quoteId", "total", "poNumber", "createdAt")
SELECT q."id", round(s."subtotal" + round(s."subtotal" * q."gstPct" / 100, 2), 2), q."acceptedPo", coalesce(q."acceptedAt", q."updatedAt")
FROM "quotes" q
CROSS JOIN LATERAL (
	SELECT coalesce(sum(round((l->>'qty')::numeric * (l->>'unitPrice')::numeric * (1 - least(greatest(coalesce((l->>'discountPct')::numeric, 0), 0), 100) / 100), 2)), 0) AS "subtotal"
	FROM jsonb_array_elements(q."items") l
) s
WHERE q."status" = 'accepted'
ORDER BY coalesce(q."acceptedAt", q."updatedAt"), q."id"
ON CONFLICT ("quoteId") DO NOTHING;
