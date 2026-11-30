import { describe, it, expect, afterAll } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { createCaller } from "../root";
import { db } from "../../client";
import { artworks, categories, siteMenu } from "../../schema";
import { paintingCategoryId } from "../../test-utils/category";

const caller = createCaller({ db, userId: "test-admin" } as const);
const publicCaller = createCaller({ db, userId: null } as never);
const suffix = `${Date.now()}`;
const categoryIds: string[] = [];
const artworkIds: string[] = [];

afterAll(async () => {
  if (artworkIds.length) await db.delete(artworks).where(inArray(artworks.id, artworkIds));
  if (categoryIds.length) await db.delete(categories).where(inArray(categories.id, categoryIds));
});

async function category(name: string, kind: "painting" | "photograph" = "photograph") {
  const c = await caller.categories.create({ title: `${name} ${suffix}`, kind });
  categoryIds.push(c.id);
  return c;
}

async function pieceIn(categoryId: string, name: string, deleted = false) {
  const a = await caller.artworks.create({ title: `${name}-${suffix}`, categoryId });
  artworkIds.push(a.id);
  if (deleted) await db.update(artworks).set({ deletedAt: new Date() }).where(eq(artworks.id, a.id));
  return a;
}

describe("categories.create", () => {
  it("derives the slug from the title and starts unpublished", async () => {
    const c = await category("Fog Study");
    expect(c.slug).toBe(`fog-study-${suffix}`);
    expect(c.published).toBe(false);
    expect(c.kind).toBe("photograph");
  });

  it("uses an explicit slug", async () => {
    const c = await caller.categories.create({ title: "Prints", kind: "photograph", slug: `Prints ${suffix}` });
    categoryIds.push(c.id);
    expect(c.slug).toBe(`prints-${suffix}`);
  });

  it("rejects a reserved slug and names it", async () => {
    await expect(caller.categories.create({ title: "About", kind: "painting" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: '"about" is reserved for another page. Pick a different address.',
    });
  });

  it("rejects gallery, which belongs to the seeded Paintings row", async () => {
    await expect(
      caller.categories.create({ title: "Anything", kind: "painting", slug: "gallery" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("rejects a duplicate slug", async () => {
    const c = await category("Dupe");
    await expect(
      caller.categories.create({ title: "Other", kind: "photograph", slug: c.slug }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("rejects a title with no usable slug", async () => {
    await expect(caller.categories.create({ title: "!!!", kind: "photograph" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });
});

describe("categories.update", () => {
  it("edits the title, publish state and SEO fields", async () => {
    const c = await category("Edit Me");
    const u = await caller.categories.update({
      id: c.id,
      title: "Edited",
      published: true,
      seoTitle: "Seo",
      seoDescription: "Desc",
    });
    expect(u).toMatchObject({ title: "Edited", published: true, seoTitle: "Seo", seoDescription: "Desc", kind: "photograph" });
  });

  it("changes the slug of an ordinary category", async () => {
    const c = await category("Move Me");
    const u = await caller.categories.update({ id: c.id, slug: `Moved ${suffix}` });
    expect(u.slug).toBe(`moved-${suffix}`);
  });

  it("rejects a reserved or taken slug", async () => {
    const [a, b] = [await category("Slug A"), await category("Slug B")];
    await expect(caller.categories.update({ id: a.id, slug: "studio" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller.categories.update({ id: a.id, slug: b.slug })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("keeps the Paintings address", async () => {
    const id = await paintingCategoryId();
    await expect(caller.categories.update({ id, slug: "paintings" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "The Paintings address stays /gallery/, because piece pages live under it.",
    });
  });

  it("allows re-sending the unchanged Paintings slug and other edits", async () => {
    const id = await paintingCategoryId();
    const before = await db.query.categories.findFirst({ where: eq(categories.id, id) });
    const u = await caller.categories.update({ id, slug: "gallery", seoTitle: before!.seoTitle });
    expect(u.slug).toBe("gallery");
  });

  it("reports a missing category", async () => {
    await expect(
      caller.categories.update({ id: "00000000-0000-4000-8000-000000000000", title: "x" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("categories.delete", () => {
  it("blocks while a live piece belongs there", async () => {
    const c = await category("Live");
    await pieceIn(c.id, "live-piece");
    await expect(caller.categories.delete({ id: c.id })).rejects.toMatchObject({
      code: "CONFLICT",
      message: "1 piece still belongs here. Move it to another category first.",
    });
  });

  it("pluralises the live count", async () => {
    const c = await category("Live Two");
    await pieceIn(c.id, "live-a");
    await pieceIn(c.id, "live-b");
    await expect(caller.categories.delete({ id: c.id })).rejects.toMatchObject({
      message: "2 pieces still belong here. Move them to another category first.",
    });
  });

  it("blocks while only a soft-deleted piece belongs there", async () => {
    const c = await category("Trashed");
    await pieceIn(c.id, "trashed-piece", true);
    await expect(caller.categories.delete({ id: c.id })).rejects.toMatchObject({
      code: "CONFLICT",
      message: "1 deleted piece still belongs here. Restore and move it, or delete it for good.",
    });
  });

  it("pluralises the deleted count", async () => {
    const c = await category("Trashed Two");
    await pieceIn(c.id, "trashed-a", true);
    await pieceIn(c.id, "trashed-b", true);
    await expect(caller.categories.delete({ id: c.id })).rejects.toMatchObject({
      message: "2 deleted pieces still belong here. Restore and move them, or delete them for good.",
    });
  });

  it("deletes an empty category", async () => {
    const c = await category("Empty");
    await caller.categories.delete({ id: c.id });
    expect(await db.query.categories.findFirst({ where: eq(categories.id, c.id) })).toBeUndefined();
  });
});

describe("categories.delete of Paintings", () => {
  it("is refused, because the gallery depends on it", async () => {
    await expect(caller.categories.delete({ id: await paintingCategoryId() })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Paintings can't be deleted, because /gallery/ and every piece page depend on it.",
    });
    expect(await paintingCategoryId()).toBeTruthy();
  });
});

describe("categories.list", () => {
  it("counts live and deleted pieces separately", async () => {
    const c = await category("Counted");
    await pieceIn(c.id, "count-live");
    await pieceIn(c.id, "count-live-2");
    await pieceIn(c.id, "count-gone", true);
    const row = (await caller.categories.list()).find((r) => r.id === c.id);
    expect(row).toMatchObject({ pieceCount: 2, deletedCount: 1 });
  });

  it("requires a signed-in admin", async () => {
    await expect(publicCaller.categories.list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

describe("categories.listPublic", () => {
  it("returns only published rows with the public fields", async () => {
    const hidden = await category("Hidden");
    const shown = await category("Shown");
    await caller.categories.update({ id: shown.id, published: true, seoTitle: "S" });
    const rows = await publicCaller.categories.listPublic();
    expect(rows.find((r) => r.id === hidden.id)).toBeUndefined();
    expect(rows.find((r) => r.id === shown.id)).toEqual({
      id: shown.id,
      slug: shown.slug,
      title: shown.title,
      kind: "photograph",
      seoTitle: "S",
      seoDescription: null,
    });
  });
});

describe("categories.update of Paintings", () => {
  it("refuses to hide it, because /gallery/ depends on it", async () => {
    await expect(
      caller.categories.update({ id: await paintingCategoryId(), published: false }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Paintings stays shown, because /gallery/ and every piece page depend on it.",
    });
    const row = await db.query.categories.findFirst({ where: eq(categories.id, await paintingCategoryId()) });
    expect(row?.published).toBe(true);
  });
});

describe("categories.delete while the menu links to it", () => {
  async function withMenu(menu: { items: unknown[]; button: unknown }, run: () => Promise<void>) {
    const before = await db.query.siteMenu.findFirst({ where: eq(siteMenu.id, 1) });
    await db.update(siteMenu).set(menu as never).where(eq(siteMenu.id, 1));
    try {
      await run();
    } finally {
      await db.update(siteMenu).set({ items: before!.items, button: before!.button }).where(eq(siteMenu.id, 1));
    }
  }
  const message = "The menu still links to this category. Remove it from the menu first.";

  it("is refused for a menu item", async () => {
    const c = await category("In Menu");
    await withMenu({ items: [{ label: "Fog", target: { type: "category", id: c.id } }], button: null }, async () => {
      await expect(caller.categories.delete({ id: c.id })).rejects.toMatchObject({ code: "CONFLICT", message });
    });
    await caller.categories.delete({ id: c.id });
  });

  it("is refused for the button", async () => {
    const c = await category("On Button");
    await withMenu(
      { items: [], button: { label: "Fog", target: { type: "category", id: c.id } } },
      async () => {
        await expect(caller.categories.delete({ id: c.id })).rejects.toMatchObject({ code: "CONFLICT", message });
      },
    );
  });
});

describe("categories.delete and menu.save", () => {
  it("wait for each other, so a delete cannot slip past a menu save that links the category", async () => {
    const c = await category("Race");
    const [before] = await db.select().from(siteMenu).where(eq(siteMenu.id, 1));
    let deleting: Promise<unknown> | undefined;
    try {
      await db.transaction(async (tx) => {
        // Stand in for a menu save in another tab that is mid-way.
        await tx.select().from(siteMenu).where(eq(siteMenu.id, 1)).for("update");
        deleting = caller.categories.delete({ id: c.id }).then(
          () => "deleted",
          (err) => err,
        );
        await new Promise((r) => setTimeout(r, 300));
        await tx
          .update(siteMenu)
          .set({ items: [{ label: "race", target: { type: "category", id: c.id } }] })
          .where(eq(siteMenu.id, 1));
      });
      expect(await deleting).toMatchObject({ code: "CONFLICT" });
      expect(await db.select().from(categories).where(eq(categories.id, c.id))).toHaveLength(1);
    } finally {
      await deleting;
      await db.update(siteMenu).set({ items: before.items, button: before.button }).where(eq(siteMenu.id, 1));
    }
  });
});
