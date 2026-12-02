import { describe, it, expect } from "vitest";
import {
  MENU_LABEL_MAX,
  MENU_MAX_ITEMS,
  MENU_PAGES,
  menuSchema,
  resolveMenu,
  wallPath,
  type Menu,
} from "./site-menu";

const PAINTINGS = "0b1c1c0e-6f4a-4f55-8a53-1d1d3a1f0001";
const PHOTOS = "0b1c1c0e-6f4a-4f55-8a53-1d1d3a1f0002";

const seeded = {
  items: [
    { label: "on the wall", target: { type: "category", id: PAINTINGS } },
    { label: "through the lens", target: { type: "category", id: PHOTOS } },
    { label: "in the studio", target: { type: "page", path: "/about" } },
    { label: "instagram", target: { type: "link", url: "https://www.instagram.com/test_account" } },
  ],
  button: { label: "write to someone", target: { type: "page", path: "/get-a-piece" } },
};

const categories = [
  { id: PAINTINGS, slug: "gallery", published: true },
  { id: PHOTOS, slug: "photographs", published: true },
];

const item = (label: string) => ({ label, target: { type: "page", path: "/about" } });

describe("constants", () => {
  it("exposes the menu limits and pages", () => {
    expect(MENU_MAX_ITEMS).toBe(4);
    expect(MENU_LABEL_MAX).toBe(24);
    expect(MENU_PAGES).toEqual(["/", "/about", "/get-a-piece", "/letters/welcome"]);
  });
});

describe("menuSchema", () => {
  it("accepts the seeded menu", () => {
    expect(menuSchema.safeParse(seeded).success).toBe(true);
  });

  it("accepts a null button", () => {
    expect(menuSchema.safeParse({ ...seeded, button: null }).success).toBe(true);
  });

  it("rejects 5 items", () => {
    const items = [...seeded.items, item("fifth")];
    expect(menuSchema.safeParse({ ...seeded, items }).success).toBe(false);
  });

  it("rejects an empty label", () => {
    expect(menuSchema.safeParse({ ...seeded, items: [item("")] }).success).toBe(false);
    expect(menuSchema.safeParse({ ...seeded, items: [item("   ")] }).success).toBe(false);
  });

  it("rejects a 25-character label and accepts 24", () => {
    expect(menuSchema.safeParse({ ...seeded, items: [item("a".repeat(25))] }).success).toBe(false);
    expect(menuSchema.safeParse({ ...seeded, items: [item("a".repeat(24))] }).success).toBe(true);
  });

  it("rejects a non-https link", () => {
    const items = [{ label: "x", target: { type: "link", url: "http://x.test" } }];
    expect(menuSchema.safeParse({ ...seeded, items }).success).toBe(false);
  });

  it("rejects a malformed link without throwing", () => {
    const items = [{ label: "x", target: { type: "link", url: "nope" } }];
    expect(menuSchema.safeParse({ ...seeded, items }).success).toBe(false);
  });

  it("rejects a page outside the allowed list", () => {
    const items = [{ label: "x", target: { type: "page", path: "/admin" } }];
    expect(menuSchema.safeParse({ ...seeded, items }).success).toBe(false);
  });

  it("rejects a category id that is not a uuid", () => {
    const items = [{ label: "x", target: { type: "category", id: "nope" } }];
    expect(menuSchema.safeParse({ ...seeded, items }).success).toBe(false);
  });

  it("validates the button like an item", () => {
    const button = { label: "", target: { type: "page", path: "/about" } };
    expect(menuSchema.safeParse({ ...seeded, button }).success).toBe(false);
  });

  it("trims label ends but keeps inner spacing", () => {
    const parsed = menuSchema.parse({ ...seeded, items: [item("  through  the lens  ")] });
    expect(parsed.items[0].label).toBe("through  the lens");
  });
});

describe("wallPath", () => {
  it("maps gallery to /gallery/ and other slugs to /<slug>/", () => {
    expect(wallPath("gallery")).toBe("/gallery/");
    expect(wallPath("photographs")).toBe("/photographs/");
  });
});

describe("resolveMenu", () => {
  const menu = menuSchema.parse(seeded) satisfies Menu;

  it("resolves categories, pages and links in order", () => {
    expect(resolveMenu(menu, categories)).toEqual({
      links: [
        { label: "on the wall", url: "/gallery/" },
        { label: "through the lens", url: "/photographs/" },
        { label: "in the studio", url: "/about" },
        { label: "instagram", url: "https://www.instagram.com/test_account" },
      ],
      button: { label: "write to someone", url: "/get-a-piece" },
    });
  });

  it("skips items whose category is missing or unpublished", () => {
    const result = resolveMenu(menu, [
      { id: PAINTINGS, slug: "gallery", published: false },
    ]);
    expect(result.links.map((l) => l.label)).toEqual(["in the studio", "instagram"]);
  });

  it("returns a null button when none is set or its category is gone", () => {
    expect(resolveMenu({ ...menu, button: null }, categories).button).toBeNull();
    const button = { label: "see", target: { type: "category" as const, id: PHOTOS } };
    expect(resolveMenu({ ...menu, button }, []).button).toBeNull();
  });
});
