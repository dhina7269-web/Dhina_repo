ALTER TABLE "products" ADD COLUMN "slug" varchar(300) NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_slug_unique" UNIQUE("slug");