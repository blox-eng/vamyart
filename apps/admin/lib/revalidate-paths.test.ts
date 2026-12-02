import { describe, it, expect } from "vitest";
import { collectionRevalidatePaths, pieceRevalidatePaths } from "./revalidate-paths";

const walls = ["/gallery/", "/photographs/"];

describe("collectionRevalidatePaths", () => {
  it("covers home, every wall and each collection page on each wall", () => {
    expect(collectionRevalidatePaths(["oil", "sofia"], walls)).toEqual([
      "/",
      "/gallery/",
      "/photographs/",
      "/gallery/collections/oil/",
      "/gallery/collections/sofia/",
      "/photographs/collections/oil/",
      "/photographs/collections/sofia/",
    ]);
  });

  it("works with no collections", () => {
    expect(collectionRevalidatePaths([], ["/gallery/"])).toEqual(["/", "/gallery/"]);
  });
});

describe("pieceRevalidatePaths", () => {
  it("refreshes both walls, their collection pages, the piece and home", () => {
    const paths = pieceRevalidatePaths("fog", ["sofia"], walls);
    expect(paths).toEqual(
      expect.arrayContaining([
        "/",
        "/gallery/",
        "/photographs/",
        "/gallery/collections/sofia/",
        "/photographs/collections/sofia/",
        "/gallery/fog/",
      ]),
    );
  });

  it("omits the piece page for whole-wall operations", () => {
    expect(pieceRevalidatePaths(null, ["oil"], ["/gallery/"])).toEqual([
      "/",
      "/gallery/",
      "/gallery/collections/oil/",
    ]);
  });
});
