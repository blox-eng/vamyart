import { and, eq, isNull } from "drizzle-orm";
import { db } from "../client";
import { artworks } from "../schema";

// A piece a visitor may see: published, not deleted, in a shown category.
// Public reads of its products and auction go through this, so hiding a
// piece or its category hides its prices too.
export async function visibleArtworkBySlug(slug: string) {
  const found = await db.query.artworks.findFirst({
    where: and(eq(artworks.slug, slug), eq(artworks.published, true), isNull(artworks.deletedAt)),
    with: { category: { columns: { published: true } } },
  });
  if (!found?.category.published) return null;
  const { category: _category, ...artwork } = found;
  return artwork;
}
