import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { router, publicProcedure, protectedProcedure } from "../index";
import { db } from "../../client";
import { categories, siteMenu } from "../../schema";
import { collectionCoverUrl } from "./collections";
import {
  allOrder,
  collectionOrder,
  landingOrder,
  pieceAltText,
  publicFilters,
  wallHeading,
  type OrderCollection,
  type OrderPiece,
} from "../../services/gallery";
import { wallPath } from "../../services/site-menu";
import { isPieceSold, pieceSoldAt } from "../../services/variant-sold";

export type GalleryImage = { url: string; width: number | null; height: number | null; alt: string };
export type GalleryPiece = {
  slug: string;
  title: string;
  excerpt: string | null;
  medium: string | null;
  year: number | null;
  editionSize: number | null;
  sold: boolean;
  soldAt: string | null;
  image: GalleryImage | null;
};

const bySortOrder = (a: { sortOrder: number; title: string }, b: { sortOrder: number; title: string }) =>
  a.sortOrder - b.sortOrder || a.title.localeCompare(b.title);

async function loadGallery() {
  const [collectionRows, pieceRows, categoryRows, menuRow] = await Promise.all([
    db.query.collections.findMany({
      with: { pieces: { orderBy: (ac, { asc }) => [asc(ac.sortOrder)] } },
    }),
    db.query.artworks.findMany({
      with: {
        images: { orderBy: (img, { asc }) => [asc(img.sortOrder)] },
        product: { with: { variants: true } },
      },
    }),
    db.select().from(categories),
    db.query.siteMenu.findFirst({ where: eq(siteMenu.id, 1) }),
  ]);
  const categoryById = new Map(categoryRows.map((c) => [c.id, c]));

  const orderCollections: OrderCollection[] = collectionRows.map((c) => ({
    id: c.id,
    slug: c.slug,
    title: c.title,
    published: c.published,
    deleted: c.deletedAt != null,
    onLanding: c.onLanding,
    sortOrder: c.sortOrder,
    updatedAt: c.updatedAt,
    pieceIds: c.pieces.map((ac) => ac.artworkId),
  }));
  const orderPieces: OrderPiece[] = pieceRows.map((a) => ({
    id: a.id,
    categoryId: a.categoryId,
    published: a.published && (categoryById.get(a.categoryId)?.published ?? false),
    deleted: a.deletedAt != null,
    sortOrder: a.sortOrder,
    title: a.title,
    updatedAt: a.updatedAt,
  }));

  const piecesById = new Map(
    pieceRows.map((a): [string, GalleryPiece] => {
      const img = a.images.find((i) => i.isPrimary) ?? a.images[0] ?? null;
      const url = img ? collectionCoverUrl(img.storagePath, null) : null;
      const variants = a.product.flatMap((p) => p.variants);
      return [
        a.id,
        {
          slug: a.slug,
          title: a.title.trim(),
          excerpt: a.excerpt,
          medium: a.medium,
          year: a.year,
          editionSize: a.editionSize,
          sold: isPieceSold(a.status, variants),
          soldAt: pieceSoldAt(variants)?.toISOString() ?? null,
          image:
            img && url
              ? {
                  url,
                  width: img.width,
                  height: img.height,
                  alt: pieceAltText({ altText: img.altText ?? null, title: a.title, medium: a.medium }),
                }
              : null,
        },
      ];
    })
  );

  const toPieces = (ids: string[]) => ids.map((id) => piecesById.get(id)!);
  const menuItems = menuRow?.items ?? [];
  const publishedCategories = categoryRows.filter((c) => c.published).sort(bySortOrder);
  const piecesOf = (categoryId: string) => orderPieces.filter((p) => p.categoryId === categoryId);
  const publishedPieceSlugs = pieceRows
    .filter((a, i) => orderPieces[i].published && !orderPieces[i].deleted)
    .map((a) => a.slug);
  return {
    collectionRows,
    orderCollections,
    orderPieces,
    toPieces,
    menuItems,
    publishedCategories,
    piecesOf,
    publishedPieceSlugs,
  };
}

export const galleryRouter = router({
  landing: publicProcedure.query(async (): Promise<GalleryPiece[]> => {
    const { orderCollections, orderPieces, toPieces } = await loadGallery();
    return toPieces(landingOrder(orderCollections, orderPieces));
  }),

  wall: publicProcedure
    .input(z.object({ categorySlug: z.string().min(1).default("gallery"), collectionSlug: z.string().min(1).optional() }))
    .query(async ({ input }) => {
      // Scanners hit every address; turn them away with one small query.
      const [known] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(and(eq(categories.slug, input.categorySlug), eq(categories.published, true)));
      if (!known) throw new TRPCError({ code: "NOT_FOUND", message: "Wall not found" });

      const { collectionRows, orderCollections, toPieces, menuItems, publishedCategories, piecesOf } =
        await loadGallery();
      const category = publishedCategories.find((c) => c.slug === input.categorySlug);
      if (!category) throw new TRPCError({ code: "NOT_FOUND", message: "Wall not found" });

      const wallPieces = piecesOf(category.id);
      const filters = publicFilters(orderCollections, wallPieces);
      const categoryInfo = {
        slug: category.slug,
        title: category.title,
        kind: category.kind,
        heading: wallHeading(menuItems, category),
        seoTitle: category.seoTitle,
        seoDescription: category.seoDescription,
        wallPath: wallPath(category.slug),
      };

      if (!input.collectionSlug) {
        return {
          pieces: toPieces(allOrder(orderCollections, wallPieces)),
          filters,
          collection: null,
          category: categoryInfo,
        };
      }

      const slug = input.collectionSlug;
      const row = filters.some((f) => f.slug === slug) ? collectionRows.find((c) => c.slug === slug) : undefined;
      const ordered = orderCollections.find((c) => c.slug === slug);
      if (!row || !ordered) throw new TRPCError({ code: "NOT_FOUND", message: "Collection not found" });

      const pieces = toPieces(collectionOrder(ordered, wallPieces));
      return {
        pieces,
        filters,
        collection: {
          slug: row.slug,
          title: row.title,
          description: row.description,
          seoTitle: row.seoTitle,
          seoDescription: row.seoDescription,
          coverUrl: collectionCoverUrl(row.coverImagePath, null) ?? pieces[0]?.image?.url ?? null,
        },
        category: categoryInfo,
      };
    }),

  paths: publicProcedure.query(async () => {
    const { orderCollections, publishedCategories, piecesOf } = await loadGallery();
    return {
      walls: publishedCategories.map((c) => wallPath(c.slug)),
      collections: publishedCategories.flatMap((c) =>
        publicFilters(orderCollections, piecesOf(c.id)).map((f) => ({
          categorySlug: c.slug,
          collectionSlug: f.slug,
          path: `${wallPath(c.slug)}collections/${f.slug}/`,
          updatedAt: f.updatedAt,
        }))
      ),
    };
  }),

  allPublicPaths: protectedProcedure.query(async () => {
    const { orderCollections, publishedCategories, piecesOf, publishedPieceSlugs } = await loadGallery();
    const walls = publishedCategories.map((c) => wallPath(c.slug));
    const collectionPages = publishedCategories.flatMap((c) =>
      publicFilters(orderCollections, piecesOf(c.id)).map((f) => `${wallPath(c.slug)}collections/${f.slug}/`)
    );
    return [
      "/",
      "/about/",
      "/get-a-piece/",
      "/letters/welcome/",
      ...walls,
      ...collectionPages,
      ...publishedPieceSlugs.map((slug) => `/gallery/${slug}/`),
    ];
  }),
});
