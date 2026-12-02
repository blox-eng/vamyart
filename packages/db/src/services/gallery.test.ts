import { describe, it, expect } from "vitest";
import {
  publicFilters,
  allOrder,
  collectionOrder,
  landingOrder,
  aspectOf,
  pieceAltText,
  wallHeading,
  type OrderCollection,
  type OrderPiece,
} from "./gallery";

const piece = (id: string, o: Partial<OrderPiece> = {}): OrderPiece => ({
  id,
  categoryId: "paintings",
  published: true,
  deleted: false,
  sortOrder: 0,
  title: id,
  updatedAt: new Date("2026-01-01T00:00:00Z"),
  ...o,
});
const col = (id: string, pieceIds: string[], o: Partial<OrderCollection> = {}): OrderCollection => ({
  id,
  slug: id,
  title: id,
  published: true,
  deleted: false,
  onLanding: true,
  sortOrder: 0,
  pieceIds,
  updatedAt: new Date("2026-01-01T00:00:00Z"),
  ...o,
});

describe("publicFilters", () => {
  it("excludes a published collection whose only piece is unpublished, and excludes drafts", () => {
    const pieces = [piece("a", { published: false }), piece("b")];
    const cols = [col("empty", ["a"]), col("draft", ["b"], { published: false }), col("ok", ["b"])];
    expect(publicFilters(cols, pieces)).toEqual([{ slug: "ok", title: "ok", updatedAt: "2026-01-01T00:00:00.000Z" }]);
  });

  it("dates a filter by the newest of the collection and its visible pieces", () => {
    const pieces = [
      piece("new", { updatedAt: new Date("2026-03-01T00:00:00Z") }),
      piece("hidden-newer", { published: false, updatedAt: new Date("2026-09-01T00:00:00Z") }),
      piece("old", { updatedAt: new Date("2026-02-01T00:00:00Z") }),
    ];
    const cols = [
      col("a", ["old", "new", "hidden-newer"], { updatedAt: new Date("2026-02-15T00:00:00Z") }),
      col("b", ["old"], { updatedAt: new Date("2026-04-01T00:00:00Z") }),
    ];
    const [a, b] = publicFilters(cols, pieces);
    expect(a.updatedAt).toBe("2026-03-01T00:00:00.000Z");
    expect(b.updatedAt).toBe("2026-04-01T00:00:00.000Z");
  });
});

describe("allOrder", () => {
  it("lists a piece in two collections once, at its first position", () => {
    const pieces = [piece("p1"), piece("p2")];
    const cols = [col("selected", ["p2", "p1"], { sortOrder: 1 }), col("oil", ["p1"], { sortOrder: 0 })];
    expect(allOrder(cols, pieces)).toEqual(["p1", "p2"]);
  });

  it("appends unassigned and draft-only pieces by sortOrder then title", () => {
    const pieces = [
      piece("in"),
      piece("loose-b", { title: "B", sortOrder: 1 }),
      piece("loose-a", { title: "A", sortOrder: 1 }),
      piece("draft-only", { title: "Z", sortOrder: 0 }),
    ];
    const cols = [col("c", ["in"]), col("d", ["draft-only"], { published: false })];
    expect(allOrder(cols, pieces)).toEqual(["in", "draft-only", "loose-a", "loose-b"]);
  });
});

describe("landingOrder", () => {
  const pieces = [piece("a"), piece("b")];
  it("skips a collection with onLanding false", () => {
    const cols = [col("on", ["a"]), col("off", ["b"], { onLanding: false })];
    expect(landingOrder(cols, pieces)).toEqual(["a"]);
  });
  it("returns [] when no collection is on", () => {
    expect(landingOrder([col("off", ["a"], { onLanding: false })], pieces)).toEqual([]);
  });
});

describe("aspectOf", () => {
  it("is width over height", () => {
    expect(aspectOf({ width: 1200, height: 800 })).toBe(1.5);
  });
  it("falls back to 0.8 when unknown or invalid", () => {
    expect(aspectOf({ width: null, height: 800 })).toBe(0.8);
    expect(aspectOf({ width: 0, height: 0 })).toBe(0.8);
  });
});

describe("pieceAltText", () => {
  it("generates from title and medium", () => {
    expect(pieceAltText({ altText: null, title: "Silence", medium: "Oil on canvas" })).toBe(
      "Silence, Oil on canvas, by Maeve Vamy"
    );
  });
  it("omits a missing medium", () => {
    expect(pieceAltText({ altText: null, title: "Silence", medium: null })).toBe("Silence, by Maeve Vamy");
  });
  it("falls back when altText is blank", () => {
    expect(pieceAltText({ altText: "  ", title: "Silence", medium: null })).toBe("Silence, by Maeve Vamy");
  });
  it("returns custom altText trimmed", () => {
    expect(pieceAltText({ altText: "  A quiet room ", title: "Silence", medium: null })).toBe("A quiet room");
  });
  it("trims stray spaces around title and medium", () => {
    expect(pieceAltText({ altText: null, title: "Silence ", medium: "Oil on canvas " })).toBe(
      "Silence, Oil on canvas, by Maeve Vamy"
    );
    expect(pieceAltText({ altText: null, title: "Silence", medium: "  " })).toBe("Silence, by Maeve Vamy");
  });
});

describe("walls per category", () => {
  const pieces = [piece("oil"), piece("print", { categoryId: "photographs" })];
  const cols = [col("mixed", ["oil", "print"])];
  const wall = (categoryId: string) => pieces.filter((p) => p.categoryId === categoryId);

  it("shows a collection as a filter on each wall that has a piece in it", () => {
    expect(publicFilters(cols, wall("paintings")).map((f) => f.slug)).toEqual(["mixed"]);
    expect(publicFilters(cols, wall("photographs")).map((f) => f.slug)).toEqual(["mixed"]);
  });

  it("keeps only that wall's pieces in a collection", () => {
    expect(collectionOrder(cols[0], wall("photographs"))).toEqual(["print"]);
    expect(allOrder(cols, wall("paintings"))).toEqual(["oil"]);
  });

  it("drops a piece whose published flag was folded false from the landing", () => {
    const folded = [piece("oil"), piece("print", { categoryId: "photographs", published: false })];
    expect(landingOrder(cols, folded)).toEqual(["oil"]);
  });
});

describe("wallHeading", () => {
  const menu = [
    { label: "in the studio", target: { type: "page" as const, path: "/about" as const } },
    { label: "on the wall", target: { type: "category" as const, id: "paintings" } },
    { label: "again", target: { type: "category" as const, id: "paintings" } },
  ];
  it("uses the label of the first menu item pointing at the category", () => {
    expect(wallHeading(menu, { id: "paintings", title: "Paintings" })).toBe("on the wall");
  });
  it("falls back to the category title", () => {
    expect(wallHeading(menu, { id: "photographs", title: "Photographs" })).toBe("Photographs");
  });
});
