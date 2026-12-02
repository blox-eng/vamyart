import { describe, it, expect, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import { createCaller } from "../root";
import { db } from "../../client";
import { artworks } from "../../schema";
import { paintingCategoryId } from "../../test-utils/category";

const caller = createCaller({ db, userId: "test-admin" } as const);
const createdIds: string[] = [];

afterAll(async () => {
  for (const id of createdIds) await db.delete(artworks).where(eq(artworks.id, id));
});

describe("artworks.create category", () => {
  it("defaults to the first painting category", async () => {
    const a = await caller.artworks.create({ title: `Default Category ${Date.now()}` });
    createdIds.push(a.id);
    expect(a.categoryId).toBe(await paintingCategoryId());
  });
});
