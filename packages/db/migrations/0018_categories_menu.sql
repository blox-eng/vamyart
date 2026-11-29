CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"seo_title" text,
	"seo_description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_slug_unique" UNIQUE("slug"),
	CONSTRAINT "categories_kind_check" CHECK ("categories"."kind" in ('painting', 'photograph'))
);
--> statement-breakpoint
CREATE TABLE "site_menu" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"items" jsonb NOT NULL,
	"button" jsonb,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_menu_single_row_check" CHECK ("site_menu"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "site_menu" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
INSERT INTO "categories" ("slug", "title", "kind", "published", "sort_order", "seo_title", "seo_description") VALUES
	('gallery', 'Paintings', 'painting', true, 0, 'on the wall', 'Original fine art by Maeve Vamy — muted seascapes, abstract figurations, and surreal studies in warm, earthy tones.'),
	('photographs', 'Photography', 'photograph', true, 1, NULL, NULL);
--> statement-breakpoint
ALTER TABLE "artworks" ADD COLUMN "category_id" uuid;
--> statement-breakpoint
ALTER TABLE "artworks" ADD COLUMN "print_process" text;
--> statement-breakpoint
ALTER TABLE "artworks" ADD COLUMN "edition_size" integer;
--> statement-breakpoint
UPDATE "artworks" SET "category_id" = (SELECT "id" FROM "categories" WHERE "slug" = 'photographs')
	WHERE "id" IN (
		SELECT ac."artwork_id" FROM "artwork_collections" ac
		JOIN "collections" c ON c."id" = ac."collection_id"
		WHERE c."slug" = 'photography'
	);
--> statement-breakpoint
UPDATE "artworks" SET "category_id" = (SELECT "id" FROM "categories" WHERE "slug" = 'gallery')
	WHERE "category_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "artworks" ALTER COLUMN "category_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "artworks" ADD CONSTRAINT "artworks_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
UPDATE "collections" SET "deleted_at" = now(), "updated_at" = now() WHERE "slug" = 'photography';
--> statement-breakpoint
DELETE FROM "artwork_collections" WHERE "collection_id" IN (SELECT "id" FROM "collections" WHERE "slug" = 'photography');
--> statement-breakpoint
INSERT INTO "site_menu" ("id", "items", "button") VALUES (
	1,
	jsonb_build_array(
		jsonb_build_object('label', 'on the wall', 'target', jsonb_build_object('type', 'category', 'id', (SELECT "id" FROM "categories" WHERE "slug" = 'gallery'))),
		jsonb_build_object('label', 'through the lens', 'target', jsonb_build_object('type', 'category', 'id', (SELECT "id" FROM "categories" WHERE "slug" = 'photographs'))),
		jsonb_build_object('label', 'in the studio', 'target', jsonb_build_object('type', 'page', 'path', '/about')),
		jsonb_build_object('label', 'instagram', 'target', jsonb_build_object('type', 'link', 'url', 'https://www.instagram.com/maeve_vamy_art'))
	),
	jsonb_build_object('label', 'write to maeve', 'target', jsonb_build_object('type', 'page', 'path', '/get-a-piece'))
);
