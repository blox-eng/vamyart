import {
  pgTable,
  pgEnum,
  uuid,
  text,
  numeric,
  integer,
  boolean,
  timestamp,
  jsonb,
  inet,
  unique,
  uniqueIndex,
  primaryKey,
  check,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";
import type { Measurements, Palette } from "@vamy/palette";

// ─── Enums ────────────────────────────────────────────────────────────────────
export const shippingMethodType = pgEnum("shipping_method_type", ["free", "paid", "custom"]);
export const bannerScope = pgEnum("banner_scope", ["global", "page"]);

// ─── Categories ──────────────────────────────────────────────────────────────
export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    kind: text("kind").notNull().$type<"painting" | "photograph">(),
    published: boolean("published").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ kindCheck: check("categories_kind_check", sql`${t.kind} in ('painting', 'photograph')`) })
);

export type MenuTarget =
  | { type: "category"; id: string }
  | { type: "page"; path: string }
  | { type: "link"; url: string };
export type MenuEntry = { label: string; target: MenuTarget };

export const siteMenu = pgTable(
  "site_menu",
  {
    id: integer("id").primaryKey().default(1),
    items: jsonb("items").$type<MenuEntry[]>().notNull(),
    button: jsonb("button").$type<MenuEntry | null>(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({ singleRow: check("site_menu_single_row_check", sql`${t.id} = 1`) })
);

// ─── Artworks ────────────────────────────────────────────────────────────────
export const artworks = pgTable("artworks", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  year: integer("year"),
  medium: text("medium"),
  dimensions: text("dimensions"),
  categoryId: uuid("category_id")
    .notNull()
    .references(() => categories.id, { onDelete: "restrict" }),
  printProcess: text("print_process"),
  editionSize: integer("edition_size"), // null = open edition
  status: text("status").notNull().default("available"), // available | bidding | sold
  excerpt: text("excerpt"),
  description: text("description"),
  // Unused since #44; dropped in a follow-up migration after deploy.
  featured: boolean("featured").notNull().default(false),
  published: boolean("published").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  seoTitle: text("seo_title"),
  seoDescription: text("seo_description"),
  palette: jsonb("palette").$type<Palette>(),
  showPalette: boolean("show_palette").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

// ─── Artwork Images ──────────────────────────────────────────────────────────
export const artworkImages = pgTable("artwork_images", {
  id: uuid("id").defaultRandom().primaryKey(),
  artworkId: uuid("artwork_id")
    .notNull()
    .references(() => artworks.id, { onDelete: "cascade" }),
  storagePath: text("storage_path").notNull(),
  altText: text("alt_text"),
  isPrimary: boolean("is_primary").notNull().default(false),
  width: integer("width"),
  height: integer("height"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Critique ────────────────────────────────────────────────────────────────
// Tube colours the recipe solver mixes from. `owned` marks the artist's own tubes.
export const paints = pgTable("paints", {
  id: uuid("id").primaryKey().defaultRandom(),
  brand: text("brand").notNull(),
  name: text("name").notNull(),
  medium: text("medium").notNull().default("oil"),
  pigments: text("pigments").array().notNull(),
  hex: text("hex").notNull(),
  opacity: text("opacity"), // opaque | semi-opaque | semi-transparent | transparent
  source: text("source").notNull(),
  owned: boolean("owned").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => ({ brandName: unique().on(t.brand, t.name, t.medium) }));

export const critiqueRuns = pgTable("critique_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  artworkId: uuid("artwork_id").references(() => artworks.id, { onDelete: "set null" }),
  storagePath: text("storage_path").notNull(),
  prompt: text("prompt"),
  whiteBalance: jsonb("white_balance").$type<[number, number, number]>(),
  palette: jsonb("palette").$type<Palette>().notNull(),
  measurements: jsonb("measurements").$type<Measurements>(),
  status: text("status").notNull().default("queued"), // queued | running | done | failed
  model: text("model"),
  result: jsonb("result").$type<CritiqueRead>(),
  error: text("error"),
  costUsd: numeric("cost_usd", { precision: 10, scale: 6 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type CritiqueRead = {
  answer: string;
  swatchNames: string[];
  colour: string;
  value: string;
  composition: string;
};

// ─── Collections ─────────────────────────────────────────────────────────────
export const collections = pgTable("collections", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description"),
  coverImagePath: text("cover_image_path"),
  // Unused since #44; dropped in a follow-up migration after deploy.
  featured: boolean("featured").notNull().default(false),
  onLanding: boolean("on_landing").notNull().default(true),
  published: boolean("published").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  seoTitle: text("seo_title"),
  seoDescription: text("seo_description"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
});

export const artworkCollections = pgTable(
  "artwork_collections",
  {
    collectionId: uuid("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    artworkId: uuid("artwork_id")
      .notNull()
      .references(() => artworks.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => ({ pk: primaryKey({ columns: [t.collectionId, t.artworkId] }) })
);

// ─── Products ─────────────────────────────────────────────────────────────────
export const products = pgTable("products", {
  id: uuid("id").primaryKey().defaultRandom(),
  artworkId: uuid("artwork_id").references(() => artworks.id),
  productType: text("product_type").notNull(), // print | tote | sticker | ...
  name: text("name").notNull(),
  description: text("description"),
  active: boolean("active").notNull().default(true),
  featured: boolean("featured").notNull().default(false),
  shippingMethodId: uuid("shipping_method_id").references(() => shippingMethods.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Product Variants ─────────────────────────────────────────────────────────
export const productVariants = pgTable("product_variants", {
  id: uuid("id").primaryKey().defaultRandom(),
  productId: uuid("product_id").notNull().references(() => products.id),
  name: text("name").notNull(),
  price: numeric("price", { precision: 10, scale: 2 }).notNull(),
  stockQuantity: integer("stock_quantity").notNull().default(0),
  available: boolean("available").notNull().default(true),
  isOriginal: boolean("is_original").notNull().default(false),
  soldAt: timestamp("sold_at", { withTimezone: true }),
  attributes: jsonb("attributes"), // { size, paper } | { colour, material } etc.
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Variant Waitlist (back-in-stock notifications) ──────────────────────────
export const variantWaitlist = pgTable(
  "variant_waitlist",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productVariantId: uuid("product_variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    notifiedAt: timestamp("notified_at", { withTimezone: true }),
  },
  (t) => ({
    uniqueEmailVariant: unique("variant_waitlist_email_variant_unique").on(
      t.email,
      t.productVariantId,
    ),
  }),
);

// ─── Orders ───────────────────────────────────────────────────────────────────
export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  productVariantId: uuid("product_variant_id").notNull().references(() => productVariants.id),
  buyerName: text("buyer_name").notNull(),
  buyerEmail: text("buyer_email").notNull(),
  shippingAddress: jsonb("shipping_address").notNull(),
  amountPaid: numeric("amount_paid", { precision: 10, scale: 2 }).notNull(),
  stripeSessionId: text("stripe_session_id").notNull().unique(),
  status: text("status").notNull().default("paid"), // paid | shipped | cancelled | refunded
  trackingNumber: text("tracking_number"),
  trackingCarrier: text("tracking_carrier"),
  shippedAt: timestamp("shipped_at", { withTimezone: true }),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Auctions ─────────────────────────────────────────────────────────────────
export const auctions = pgTable("auctions", {
  id: uuid("id").primaryKey().defaultRandom(),
  artworkId: uuid("artwork_id").notNull().references(() => artworks.id).unique(),
  minBid: numeric("min_bid", { precision: 10, scale: 2 }).notNull(),
  minIncrement: numeric("min_increment", { precision: 10, scale: 2 }).notNull().default("100"),
  currentBid: numeric("current_bid", { precision: 10, scale: 2 }),
  bidCount: integer("bid_count").notNull().default(0),
  deadline: timestamp("deadline", { withTimezone: true }).notNull(),
  status: text("status").notNull().default("active"), // active | closed | cancelled
  productVariantId: uuid("product_variant_id").references(() => productVariants.id),
  winnerBidId: uuid("winner_bid_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Bids ─────────────────────────────────────────────────────────────────────
export const bids = pgTable("bids", {
  id: uuid("id").primaryKey().defaultRandom(),
  auctionId: uuid("auction_id").notNull().references(() => auctions.id),
  bidderName: text("bidder_name").notNull(),
  bidderEmail: text("bidder_email").notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  ipAddress: inet("ip_address"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Inquiries ────────────────────────────────────────────────────────────────
export const inquiries = pgTable("inquiries", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  pieceInterest: text("piece_interest").notNull(),
  message: text("message"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  handledAt: timestamp("handled_at", { withTimezone: true }),
  followupSentAt: timestamp("followup_sent_at", { withTimezone: true }),
});

// ─── Newsletter Subscribers ───────────────────────────────────────────────────
export const newsletterSubscribers = pgTable("newsletter_subscribers", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  subscribedAt: timestamp("subscribed_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Contacts (CRM) ───────────────────────────────────────────────────────────
// Canonical person, keyed by email. Identity (email/name) is upserted from every
// touchpoint; tags/notes/doNotContact are artist-entered and never auto-clobbered.
// Per-person activity history is derived at read time from the source tables.
export const contacts = pgTable("contacts", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  name: text("name"),
  tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
  notes: text("notes"),
  doNotContact: boolean("do_not_contact").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Shipping Methods ─────────────────────────────────────────────────────────
export const shippingMethods = pgTable("shipping_methods", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  displayText: text("display_text").notNull(),
  type: shippingMethodType("type").notNull(),
  cost: numeric("cost", { precision: 10, scale: 2 }),
  isDefault: boolean("is_default").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Banners ──────────────────────────────────────────────────────────────────
export const banners = pgTable("banners", {
  id: uuid("id").primaryKey().defaultRandom(),
  text: text("text").notNull(),
  isActive: boolean("is_active").notNull().default(false),
  scope: bannerScope("scope").notNull().default("global"),
  pageSlug: text("page_slug"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Relations ────────────────────────────────────────────────────────────────

export const artworksRelations = relations(artworks, ({ one, many }) => ({
  product: many(products),
  auction: one(auctions, { fields: [artworks.id], references: [auctions.artworkId] }),
  images: many(artworkImages),
  collections: many(artworkCollections),
  category: one(categories, { fields: [artworks.categoryId], references: [categories.id] }),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  artworks: many(artworks),
}));

export const artworkImagesRelations = relations(artworkImages, ({ one }) => ({
  artwork: one(artworks, {
    fields: [artworkImages.artworkId],
    references: [artworks.id],
  }),
}));

export const collectionsRelations = relations(collections, ({ many }) => ({
  pieces: many(artworkCollections),
}));

export const artworkCollectionsRelations = relations(artworkCollections, ({ one }) => ({
  collection: one(collections, { fields: [artworkCollections.collectionId], references: [collections.id] }),
  artwork: one(artworks, { fields: [artworkCollections.artworkId], references: [artworks.id] }),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  artwork: one(artworks, { fields: [products.artworkId], references: [artworks.id] }),
  variants: many(productVariants),
  shippingMethod: one(shippingMethods, { fields: [products.shippingMethodId], references: [shippingMethods.id] }),
}));

export const shippingMethodsRelations = relations(shippingMethods, ({ many }) => ({
  products: many(products),
}));

export const productVariantsRelations = relations(productVariants, ({ one }) => ({
  product: one(products, { fields: [productVariants.productId], references: [products.id] }),
}));

export const variantWaitlistRelations = relations(variantWaitlist, ({ one }) => ({
  productVariant: one(productVariants, {
    fields: [variantWaitlist.productVariantId],
    references: [productVariants.id],
  }),
}));

export const ordersRelations = relations(orders, ({ one }) => ({
  productVariant: one(productVariants, {
    fields: [orders.productVariantId],
    references: [productVariants.id],
  }),
}));

export const auctionsRelations = relations(auctions, ({ one, many }) => ({
  artwork: one(artworks, { fields: [auctions.artworkId], references: [artworks.id] }),
  productVariant: one(productVariants, { fields: [auctions.productVariantId], references: [productVariants.id] }),
  bids: many(bids),
}));

export const bidsRelations = relations(bids, ({ one }) => ({
  auction: one(auctions, { fields: [bids.auctionId], references: [auctions.id] }),
}));

// ─── Certificates ─────────────────────────────────────────────────────────────
export const certificates = pgTable(
  "certificates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    certNumber: text("cert_number").notNull().unique(),
    kind: text("kind").notNull(), // original | print
    artworkId: uuid("artwork_id")
      .notNull()
      .references(() => artworks.id),
    productVariantId: uuid("product_variant_id").references(() => productVariants.id),
    editionNumber: integer("edition_number"),
    editionSize: integer("edition_size"),
    buyerName: text("buyer_name"),
    imagePath: text("image_path"),
    fieldsSnapshot: jsonb("fields_snapshot").notNull(),
    issuedAt: timestamp("issued_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => ({
    // The DB itself makes "3 of 25" un-issuable twice (kept in sync with 0011 SQL).
    variantEditionUnique: uniqueIndex("certificates_variant_edition_unique")
      .on(t.productVariantId, t.editionNumber)
      .where(
        sql`"product_variant_id" IS NOT NULL AND "edition_number" IS NOT NULL AND "deleted_at" IS NULL`,
      ),
  }),
);

export const certificateSettings = pgTable("certificate_settings", {
  id: uuid("id").primaryKey().defaultRandom(),
  headerText: text("header_text").notNull(),
  studioName: text("studio_name").notNull(),
  statementTemplate: text("statement_template").notNull(),
  copyrightLine: text("copyright_line").notNull(),
  careLine: text("care_line").notNull(),
  signatureLabel: text("signature_label").notNull(),
  logoPath: text("logo_path"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const certificatesRelations = relations(certificates, ({ one }) => ({
  artwork: one(artworks, { fields: [certificates.artworkId], references: [artworks.id] }),
  productVariant: one(productVariants, {
    fields: [certificates.productVariantId],
    references: [productVariants.id],
  }),
}));
