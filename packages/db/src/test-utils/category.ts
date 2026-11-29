import { eq } from "drizzle-orm";
import { db } from "../client";
import { categories } from "../schema";

export async function paintingCategoryId(): Promise<string> {
  const [row] = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, "gallery"));
  if (!row) throw new Error("The seeded gallery category is missing; run through scripts/test-db.sh.");
  return row.id;
}
