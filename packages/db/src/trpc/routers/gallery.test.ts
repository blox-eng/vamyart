import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { createCaller } from "../root";
import { db } from "../../client";
import { artworks, artworkImages, artworkCollections, collections, categories } from "../../schema";
import { paintingCategoryId } from "../../test-utils/category";

const caller = createCaller({ db, userId: "test-admin" } as const);
const suffix = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
const slug = (s: string) => `${s}-${suffix}`;
const artworkIds: string[] = [];
const collectionIds: string[] = [];
const categoryIds: string[] = [];
let photoCategoryId: string;
let photoSlug: string;

beforeAll(async () => {
  const categoryId = await paintingCategoryId();
  photoSlug = slug("photos");
  const [photoCategory] = await db
    .insert(categories)
    .values({ slug: photoSlug, title: `Photos ${suffix}`, kind: "photograph", published: true, sortOrder: 50 })
    .returning();
  photoCategoryId = photoCategory.id;
  categoryIds.push(photoCategory.id);
  const [first, second, hidden, offPiece] = await db
    .insert(artworks)
    .values([
      { slug: slug("g-first"), title: "A first", categoryId, published: true, sortOrder: 0 },
      { slug: slug("g-second"), title: "B second", categoryId, published: true, sortOrder: 1 },
      { slug: slug("g-hidden"), title: "C hidden", categoryId, published: false },
      { slug: slug("g-offpiece"), title: "D off landing", categoryId, published: true, sortOrder: 2 },
    ])
    .returning();
  artworkIds.push(first.id, second.id, hidden.id, offPiece.id);
  const [photo] = await db
    .insert(artworks)
    .values({
      slug: slug("g-photo"),
      title: "E photo",
      categoryId: photoCategoryId,
      published: true,
      sortOrder: 3,
      editionSize: 5,
      year: 2024,
    })
    .returning();
  artworkIds.push(photo.id);
  await db.insert(artworkImages).values({
    artworkId: first.id,
    storagePath: `test/${suffix}.jpg`,
    isPrimary: true,
    width: 1000,
    height: 1250,
  });

  const [on, off, draftOnly, photoOnly] = await db
    .insert(collections)
    .values([
      { slug: slug("g-on"), title: `On ${suffix}`, published: true, onLanding: true, sortOrder: -100 },
      { slug: slug("g-off"), title: `Off ${suffix}`, published: true, onLanding: false, sortOrder: -99 },
      { slug: slug("g-draftonly"), title: `Draft only ${suffix}`, published: true, sortOrder: -98 },
      { slug: slug("g-photoonly"), title: `Photo only ${suffix}`, published: true, sortOrder: -97 },
    ])
    .returning();
  collectionIds.push(on.id, off.id, draftOnly.id, photoOnly.id);
  await db.insert(artworkCollections).values([
    { collectionId: on.id, artworkId: first.id, sortOrder: 0 },
    { collectionId: on.id, artworkId: second.id, sortOrder: 1 },
    { collectionId: off.id, artworkId: offPiece.id, sortOrder: 0 },
    { collectionId: draftOnly.id, artworkId: hidden.id, sortOrder: 0 },
    { collectionId: on.id, artworkId: photo.id, sortOrder: 2 },
    { collectionId: photoOnly.id, artworkId: photo.id, sortOrder: 0 },
  ]);
});

afterAll(async () => {
  if (collectionIds.length) await db.delete(collections).where(inArray(collections.id, collectionIds));
  if (artworkIds.length) await db.delete(artworks).where(inArray(artworks.id, artworkIds));
  if (categoryIds.length) await db.delete(categories).where(inArray(categories.id, categoryIds));
});

describe("gallery router", () => {
  it("landing lists the on-landing collection's pieces in order and omits the onLanding:false collection's published piece", async () => {
    const slugs = (await caller.gallery.landing()).map((p) => p.slug);
    expect(slugs.indexOf(slug("g-first"))).toBeGreaterThanOrEqual(0);
    expect(slugs.indexOf(slug("g-second"))).toBe(slugs.indexOf(slug("g-first")) + 1);
    expect(slugs).not.toContain(slug("g-offpiece"));
  });

  it("wall({}) keeps the onLanding:false collection as a filter and lists its piece", async () => {
    const { filters, pieces } = await caller.gallery.wall({});
    expect(filters.map((f) => f.slug)).toEqual(expect.arrayContaining([slug("g-on"), slug("g-off")]));
    expect(pieces.map((p) => p.slug)).toContain(slug("g-offpiece"));
  });

  it("a collection holding only an unpublished piece is not a filter", async () => {
    const { filters, pieces } = await caller.gallery.wall({});
    expect(filters.map((f) => f.slug)).not.toContain(slug("g-draftonly"));
    expect(pieces.map((p) => p.slug)).not.toContain(slug("g-hidden"));
  });

  it("wall with a collectionSlug returns only that collection's pieces and its title", async () => {
    const { pieces, collection } = await caller.gallery.wall({ collectionSlug: slug("g-on") });
    expect(pieces.map((p) => p.slug)).toEqual([slug("g-first"), slug("g-second")]);
    expect(collection?.title).toBe(`On ${suffix}`);
  });

  it("wall rejects an unknown collection with NOT_FOUND", async () => {
    await expect(caller.gallery.wall({ collectionSlug: "nope-" + suffix })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("returns image dimensions", async () => {
    const { pieces } = await caller.gallery.wall({ collectionSlug: slug("g-on") });
    expect(pieces[0].image).toMatchObject({ width: 1000, height: 1250 });
    expect(pieces[1].image).toBeNull();
  });

  it("the default wall is gallery and excludes photographs", async () => {
    const { pieces, category } = await caller.gallery.wall({});
    expect(category.slug).toBe("gallery");
    expect(pieces.map((p) => p.slug)).not.toContain(slug("g-photo"));
    const explicit = await caller.gallery.wall({ categorySlug: "gallery", collectionSlug: slug("g-on") });
    expect(explicit.pieces.map((p) => p.slug)).toEqual([slug("g-first"), slug("g-second")]);
  });

  it("a photograph wall lists only photographs, and only its collections as filters", async () => {
    const { pieces, filters } = await caller.gallery.wall({ categorySlug: photoSlug });
    expect(pieces.map((p) => p.slug)).toEqual([slug("g-photo")]);
    expect(filters.map((f) => f.slug)).toEqual(expect.arrayContaining([slug("g-on"), slug("g-photoonly")]));
    expect(filters.map((f) => f.slug)).not.toContain(slug("g-off"));
    const inCollection = await caller.gallery.wall({ categorySlug: photoSlug, collectionSlug: slug("g-on") });
    expect(inCollection.pieces.map((p) => p.slug)).toEqual([slug("g-photo")]);
  });

  it("a collection with none of this category's pieces is NOT_FOUND on that wall", async () => {
    await expect(caller.gallery.wall({ categorySlug: photoSlug, collectionSlug: slug("g-off") })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(caller.gallery.wall({ categorySlug: "gallery", collectionSlug: slug("g-photoonly") })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("an unknown category is NOT_FOUND", async () => {
    await expect(caller.gallery.wall({ categorySlug: "nope-" + suffix })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("a junk address is turned away before the whole gallery is loaded", async () => {
    const loadPieces = vi.spyOn(db.query.artworks, "findMany");
    try {
      await expect(caller.gallery.wall({ categorySlug: "wp-login.php" })).rejects.toMatchObject({ code: "NOT_FOUND" });
      expect(loadPieces).not.toHaveBeenCalled();
    } finally {
      loadPieces.mockRestore();
    }
  });

  it("returns the category with its heading, seo and wall path", async () => {
    const gallery = (await caller.gallery.wall({})).category;
    expect(gallery).toMatchObject({ slug: "gallery", kind: "painting", heading: "on the wall", wallPath: "/gallery/" });
    const photos = (await caller.gallery.wall({ categorySlug: photoSlug })).category;
    expect(photos).toMatchObject({ title: `Photos ${suffix}`, heading: `Photos ${suffix}`, wallPath: `/${photoSlug}/`, kind: "photograph" });
  });

  it("carries edition size and year on each piece", async () => {
    const { pieces } = await caller.gallery.wall({ categorySlug: photoSlug });
    expect(pieces[0]).toMatchObject({ editionSize: 5, year: 2024 });
  });

  it("a hidden category is NOT_FOUND and its pieces leave the landing and the default wall", async () => {
    await db.update(categories).set({ published: false }).where(eq(categories.id, photoCategoryId));
    try {
      await expect(caller.gallery.wall({ categorySlug: photoSlug })).rejects.toMatchObject({ code: "NOT_FOUND" });
      expect((await caller.gallery.landing()).map((p) => p.slug)).not.toContain(slug("g-photo"));
      const paths = await caller.gallery.paths();
      expect(paths.walls).not.toContain(`/${photoSlug}/`);
      expect(paths.collections.filter((c) => c.categorySlug === photoSlug)).toEqual([]);
    } finally {
      await db.update(categories).set({ published: true }).where(eq(categories.id, photoCategoryId));
    }
  });

  it("the landing mixes categories", async () => {
    expect((await caller.gallery.landing()).map((p) => p.slug)).toContain(slug("g-photo"));
  });

  it("paths lists published walls and per-wall collections", async () => {
    const paths = await caller.gallery.paths();
    expect(paths.walls).toEqual(expect.arrayContaining(["/gallery/", `/${photoSlug}/`]));
    const pages = paths.collections.map((c) => c.path);
    expect(pages).toEqual(
      expect.arrayContaining([
        `/gallery/collections/${slug("g-on")}/`,
        `/${photoSlug}/collections/${slug("g-on")}/`,
        `/${photoSlug}/collections/${slug("g-photoonly")}/`,
      ]),
    );
    expect(pages).not.toContain(`/gallery/collections/${slug("g-photoonly")}/`);
    expect(pages).not.toContain(`/${photoSlug}/collections/${slug("g-off")}/`);
    expect(paths.collections).toContainEqual(
      expect.objectContaining({ categorySlug: photoSlug, collectionSlug: slug("g-photoonly"), updatedAt: expect.any(String) }),
    );
  });
  it("allPublicPaths lists every wall, wall collection, published piece and fixed page", async () => {
    const paths = await caller.gallery.allPublicPaths();
    expect(paths).toEqual(
      expect.arrayContaining([
        "/",
        "/about/",
        "/get-a-piece/",
        "/letters/welcome/",
        "/gallery/",
        `/${photoSlug}/`,
        `/gallery/collections/${slug("g-on")}/`,
        `/${photoSlug}/collections/${slug("g-photoonly")}/`,
        `/gallery/${slug("g-first")}/`,
        `/gallery/${slug("g-photo")}/`,
      ]),
    );
    expect(paths).not.toContain(`/gallery/${slug("g-hidden")}/`);
    expect(paths).not.toContain(`/gallery/collections/${slug("g-photoonly")}/`);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("allPublicPaths needs a signed-in studio user", async () => {
    const anon = createCaller({ db, userId: null } as never);
    await expect(anon.gallery.allPublicPaths()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});
