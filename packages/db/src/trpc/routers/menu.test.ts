import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { eq, inArray } from "drizzle-orm";
import { createCaller } from "../root";
import { db } from "../../client";
import { categories, siteMenu } from "../../schema";
import { paintingCategoryId } from "../../test-utils/category";
import type { Menu } from "../../services/site-menu";

const caller = createCaller({ db, userId: "test-admin" } as const);
const publicCaller = createCaller({ db, userId: null } as never);
const categoryIds: string[] = [];

let original: typeof siteMenu.$inferSelect | undefined;

beforeAll(async () => {
  original = await db.query.siteMenu.findFirst({ where: eq(siteMenu.id, 1) });
});

afterAll(async () => {
  vi.restoreAllMocks();
  if (original) {
    await db
      .update(siteMenu)
      .set({ items: original.items, button: original.button, updatedAt: original.updatedAt })
      .where(eq(siteMenu.id, 1));
  }
  if (categoryIds.length) await db.delete(categories).where(inArray(categories.id, categoryIds));
});

const page = (label: string, path: "/about" | "/get-a-piece" = "/about") => ({
  label,
  target: { type: "page" as const, path },
});

describe("menu.get and menu.save", () => {
  it("round-trips a saved menu", async () => {
    const paintings = await paintingCategoryId();
    const menu: Menu = {
      items: [{ label: "on the wall", target: { type: "category", id: paintings } }, page("in the studio")],
      button: page("write to someone", "/get-a-piece"),
    };
    await caller.menu.save(menu);
    expect(await caller.menu.get()).toEqual(menu);
  });

  it("rejects a category that does not exist", async () => {
    await expect(
      caller.menu.save({
        items: [{ label: "gone", target: { type: "category", id: "00000000-0000-4000-8000-000000000000" } }],
        button: null,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "That menu item points at a category that no longer exists.",
    });
  });

  it("rejects a missing category in the button too", async () => {
    await expect(
      caller.menu.save({
        items: [],
        button: { label: "gone", target: { type: "category", id: "00000000-0000-4000-8000-000000000000" } },
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("rejects more than four items, long labels and http links", async () => {
    await expect(
      caller.menu.save({ items: [1, 2, 3, 4, 5].map((n) => page(`item ${n}`)), button: null }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller.menu.save({ items: [page("x".repeat(25))], button: null })).rejects.toThrow();
    await expect(
      caller.menu.save({
        items: [{ label: "plain", target: { type: "link", url: "http://example.com" } }],
        button: null,
      }),
    ).rejects.toThrow();
  });

  it("requires a signed-in admin", async () => {
    await expect(publicCaller.menu.get()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(publicCaller.menu.save({ items: [], button: null })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

describe("menu.public", () => {
  it("drops the photography link from the seeded menu when that category is hidden", async () => {
    await db
      .update(siteMenu)
      .set({ items: original!.items, button: original!.button })
      .where(eq(siteMenu.id, 1));
    await db.update(categories).set({ published: false }).where(eq(categories.slug, "photographs"));
    try {
      const resolved = await publicCaller.menu.public();
      expect(resolved.links).toHaveLength(3);
      expect(resolved.links.map((l) => l.label)).not.toContain("through the lens");
    } finally {
      await db.update(categories).set({ published: true }).where(eq(categories.slug, "photographs"));
    }
  });

  it("resolves category links and drops unpublished categories", async () => {
    const paintings = await paintingCategoryId();
    const hidden = await caller.categories.create({ title: `Hidden Menu ${Date.now()}`, kind: "photograph" });
    categoryIds.push(hidden.id);
    await caller.menu.save({
      items: [
        { label: "on the wall", target: { type: "category", id: paintings } },
        { label: "hidden", target: { type: "category", id: hidden.id } },
        page("in the studio"),
      ],
      button: page("write to someone", "/get-a-piece"),
    });
    const resolved = await publicCaller.menu.public();
    const wall = (await db.query.categories.findFirst({ where: eq(categories.id, paintings) }))!;
    expect(resolved.links.map((l) => l.label)).toEqual(
      wall.published ? ["on the wall", "in the studio"] : ["in the studio"],
    );
    expect(resolved.button).toEqual({ label: "write to someone", url: "/get-a-piece" });
  });

  it("throws when the database fails", async () => {
    vi.spyOn(db.query.siteMenu, "findFirst").mockRejectedValueOnce(new Error("db down"));
    await expect(publicCaller.menu.public()).rejects.toThrow();
  });
});
