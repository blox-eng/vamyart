import { describe, it, expect, afterAll } from "vitest";
import { inArray } from "drizzle-orm";
import { createCaller } from "../root";
import { db } from "../../client";
import { artworks, categories } from "../../schema";

const studio = createCaller({ db, userId: "test-admin" } as const);
const visitor = createCaller({ db, userId: null } as never);
const suffix = `${Date.now()}`;
const categoryIds: string[] = [];
const artworkIds: string[] = [];

afterAll(async () => {
  if (artworkIds.length) await db.delete(artworks).where(inArray(artworks.id, artworkIds));
  if (categoryIds.length) await db.delete(categories).where(inArray(categories.id, categoryIds));
});

async function category(name: string, kind: "painting" | "photograph", published: boolean) {
  const c = await studio.categories.create({ title: `${name} ${suffix}`, kind });
  categoryIds.push(c.id);
  return published ? studio.categories.update({ id: c.id, published }) : c;
}

async function piece(name: string, categoryId: string, extra: { printProcess?: string; editionSize?: number } = {}) {
  const a = await studio.artworks.create({ title: `${name} ${suffix}`, categoryId, published: true, ...extra });
  artworkIds.push(a.id);
  return a;
}

describe("artworks carry a category and photo facts", () => {
  it("getBySlug returns the photograph's category and facts", async () => {
    const wall = await category("Fog Study", "photograph", true);
    const a = await piece("Fog Study Print", wall.id, { printProcess: "pigment print", editionSize: 5 });
    const got = await visitor.artworks.getBySlug({ slug: a.slug });
    expect(got?.printProcess).toBe("pigment print");
    expect(got?.editionSize).toBe(5);
    expect(got?.category).toEqual({
      slug: wall.slug,
      title: wall.title,
      kind: "photograph",
      wallPath: `/${wall.slug}/`,
    });
  });

  it("a piece in the seeded Paintings category lives under /gallery/", async () => {
    const a = await studio.artworks.create({ title: `Test Painting ${suffix}`, published: true });
    artworkIds.push(a.id);
    const got = await visitor.artworks.getBySlug({ slug: a.slug });
    expect(got?.category).toMatchObject({ slug: "gallery", kind: "painting", wallPath: "/gallery/" });
    expect(got?.editionSize).toBeNull();
  });

  it("hides pieces of an unpublished category from getBySlug and listPublic", async () => {
    const hidden = await category("Hidden Wall", "photograph", false);
    const shown = await category("Shown Wall", "photograph", true);
    const a = await piece("Hidden Piece", hidden.id);
    const b = await piece("Shown Piece", shown.id);
    expect(await visitor.artworks.getBySlug({ slug: a.slug })).toBeNull();
    const list = await visitor.artworks.listPublic();
    expect(list.find((p) => p.id === a.id)).toBeUndefined();
    expect(list.find((p) => p.id === b.id)?.categorySlug).toBe(shown.slug);
  });

  it("the studio list carries categoryId", async () => {
    const wall = await category("Studio Wall", "photograph", true);
    const a = await piece("Studio Piece", wall.id);
    const row = (await studio.artworks.list()).find((p) => p.id === a.id);
    expect(row?.categoryId).toBe(wall.id);
  });

  it("update sets photo facts, can clear them, and can move a piece", async () => {
    const one = await category("Move One", "photograph", true);
    const two = await category("Move Two", "photograph", true);
    const a = await piece("Moving Piece", one.id, { printProcess: "silver gelatin", editionSize: 3 });
    const moved = await studio.artworks.update({ id: a.id, categoryId: two.id, editionSize: null, printProcess: null });
    expect(moved).toMatchObject({ categoryId: two.id, editionSize: null, printProcess: null });
  });

  it("rejects a non-positive edition size", async () => {
    await expect(studio.artworks.create({ title: "Test Painting", editionSize: 0 })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });
});

describe("artworks.update category check", () => {
  it("refuses a category that does not exist", async () => {
    const wall = await category("Real Wall", "photograph", true);
    const a = await piece("Check Piece", wall.id);
    await expect(
      studio.artworks.update({ id: a.id, categoryId: "00000000-0000-4000-8000-000000000009" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", message: "That category no longer exists. Pick another one." });
  });
});
