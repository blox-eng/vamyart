import { describe, it, expect, afterAll } from "vitest";
import { inArray } from "drizzle-orm";
import { createCaller } from "../root";
import { db } from "../../client";
import { products, productVariants, artworks, auctions, categories } from "../../schema";
import { paintingCategoryId } from "../../test-utils/category";

const studio = createCaller({ db, userId: "test-admin" } as const);
const visitor = createCaller({ db, userId: null } as never);
const suffix = `${Date.now()}`;
const categoryIds: string[] = [];
const artworkIds: string[] = [];
const productIds: string[] = [];

afterAll(async () => {
  if (artworkIds.length) await db.delete(auctions).where(inArray(auctions.artworkId, artworkIds));
  if (productIds.length) await db.delete(productVariants).where(inArray(productVariants.productId, productIds));
  if (productIds.length) await db.delete(products).where(inArray(products.id, productIds));
  if (artworkIds.length) await db.delete(artworks).where(inArray(artworks.id, artworkIds));
  if (categoryIds.length) await db.delete(categories).where(inArray(categories.id, categoryIds));
});

async function featuredPiece(opts: { categoryPublished: boolean; published: boolean; deleted?: boolean }) {
  let categoryId = await paintingCategoryId();
  if (!opts.categoryPublished) {
    const c = await studio.categories.create({ title: `Hidden ${suffix}-${artworkIds.length}`, kind: "photograph" });
    categoryIds.push(c.id);
    categoryId = c.id;
  } else {
    await studio.categories.update({ id: categoryId, published: true });
  }
  const [a] = await db
    .insert(artworks)
    .values({
      slug: `vis-${suffix}-${artworkIds.length}`,
      title: "Test Painting",
      categoryId,
      published: opts.published,
      deletedAt: opts.deleted ? new Date() : null,
    })
    .returning();
  artworkIds.push(a.id);
  const [p] = await db.insert(products).values({ artworkId: a.id, productType: "print", name: "P" }).returning();
  productIds.push(p.id);
  await studio.products.setFeatured({ productId: p.id, featured: true });
  await db.insert(productVariants).values({ productId: p.id, name: "A4", price: "120", available: true });
  await db.insert(auctions).values({ artworkId: a.id, minBid: "500", deadline: new Date(Date.now() + 86_400_000) });
  return a;
}

describe("products public reads follow the piece's visibility", () => {
  it("serve a published piece in a published category", async () => {
    const a = await featuredPiece({ categoryPublished: true, published: true });
    expect((await visitor.products.getByArtworkSlug({ slug: a.slug }))?.artwork.id).toBe(a.id);
    expect((await visitor.products.getFeatured())?.artwork?.id).toBe(a.id);
    expect(await visitor.products.listByArtworkSlug({ slug: a.slug })).toHaveLength(1);
    expect((await visitor.auctions.getByArtworkSlug({ slug: a.slug }))?.artworkId).toBe(a.id);
  });

  it.each([
    ["in a hidden category", { categoryPublished: false, published: true }],
    ["unpublished", { categoryPublished: true, published: false }],
    ["deleted", { categoryPublished: true, published: true, deleted: true }],
  ])("serve nothing for a piece %s", async (_, opts) => {
    const a = await featuredPiece(opts);
    expect(await visitor.products.getByArtworkSlug({ slug: a.slug })).toBeNull();
    expect(await visitor.products.getFeatured()).toBeNull();
    expect(await visitor.products.listByArtworkSlug({ slug: a.slug })).toEqual([]);
    expect(await visitor.auctions.getByArtworkSlug({ slug: a.slug })).toBeNull();
  });
});
