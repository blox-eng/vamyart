import { z } from "zod";
import { eq, and, ne, sql, asc } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, publicProcedure } from "../index";
import { db } from "../../client";
import { artworks, categories, siteMenu } from "../../schema";
import { slugify } from "./artworks";

export const RESERVED_SLUGS = [
  "api", "about", "letters", "order", "get-a-piece", "privacy", "terms", "404", "500", "images", "_next", "studio", "gallery",
];
const PAINTINGS_SLUG = "gallery";

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

async function assertSlugAvailable(slug: string, exceptId?: string) {
  if (RESERVED_SLUGS.includes(slug)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `"${slug}" is reserved for another page. Pick a different address.`,
    });
  }
  const taken = await db
    .select({ id: categories.id })
    .from(categories)
    .where(exceptId ? and(eq(categories.slug, slug), ne(categories.id, exceptId)) : eq(categories.slug, slug));
  if (taken.length > 0) {
    throw new TRPCError({ code: "CONFLICT", message: `Slug "${slug}" is already in use.` });
  }
}

export const categoriesRouter = router({
  list: protectedProcedure.query(async () => {
    // Literal "categories"."id" on purpose: a column ref in a single-table select renders unqualified and binds to the subquery's table.
    const count = (deleted: boolean) =>
      sql<number>`(select count(*)::int from ${artworks} a where a.category_id = "categories"."id" and a.deleted_at is ${
        deleted ? sql`not null` : sql`null`
      })`;
    return db
      .select({
        id: categories.id,
        slug: categories.slug,
        title: categories.title,
        kind: categories.kind,
        published: categories.published,
        sortOrder: categories.sortOrder,
        seoTitle: categories.seoTitle,
        seoDescription: categories.seoDescription,
        createdAt: categories.createdAt,
        updatedAt: categories.updatedAt,
        pieceCount: count(false),
        deletedCount: count(true),
      })
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.title));
  }),

  create: protectedProcedure
    .input(
      z.object({
        title: z.string().trim().min(1),
        kind: z.enum(["painting", "photograph"]),
        slug: z.string().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const slug = slugify(input.slug ?? input.title);
      if (!slug) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Could not derive an address from the title." });
      }
      await assertSlugAvailable(slug);
      const [row] = await db
        .insert(categories)
        .values({
          title: input.title,
          kind: input.kind,
          slug,
          sortOrder: sql`(select coalesce(max(${categories.sortOrder}), -1) + 1 from ${categories})`,
        })
        .returning();
      return row;
    }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        title: z.string().trim().min(1).optional(),
        slug: z.string().optional(),
        published: z.boolean().optional(),
        seoTitle: z.string().nullable().optional(),
        seoDescription: z.string().nullable().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const { id, slug, ...rest } = input;
      if (rest.published === false) {
        const [target] = await db.select({ slug: categories.slug }).from(categories).where(eq(categories.id, id));
        if (target?.slug === PAINTINGS_SLUG) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Paintings stays shown, because /gallery/ and every piece page depend on it.",
          });
        }
      }
      let normalized: string | undefined;
      if (slug !== undefined) {
        normalized = slugify(slug);
        if (!normalized) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Address cannot be empty." });
        }
        const [current] = await db.select({ slug: categories.slug }).from(categories).where(eq(categories.id, id));
        if (current && normalized !== current.slug) {
          if (current.slug === PAINTINGS_SLUG) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "The Paintings address stays /gallery/, because piece pages live under it.",
            });
          }
          await assertSlugAvailable(normalized, id);
        }
      }
      const [row] = await db
        .update(categories)
        .set({ ...rest, ...(normalized !== undefined ? { slug: normalized } : {}), updatedAt: new Date() })
        .where(eq(categories.id, id))
        .returning();
      if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Category not found" });
      return row;
    }),

  delete: protectedProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ input }) =>
    // Locks the menu row, as menu.save does, so a save linking this category can't land in between.
    db.transaction(async (tx) => {
      const [menuRow] = await tx.select().from(siteMenu).where(eq(siteMenu.id, 1)).for("update");
      const [target] = await tx.select({ slug: categories.slug }).from(categories).where(eq(categories.id, input.id));
      if (target?.slug === PAINTINGS_SLUG) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Paintings can't be deleted, because /gallery/ and every piece page depend on it.",
        });
      }
      const menuTargets = [...(menuRow?.items ?? []), ...(menuRow?.button ? [menuRow.button] : [])];
      if (menuTargets.some(({ target }) => target.type === "category" && target.id === input.id)) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "The menu still links to this category. Remove it from the menu first.",
        });
      }
      const [counts] = await tx
        .select({
          live: sql<number>`count(*) filter (where ${artworks.deletedAt} is null)::int`,
          deleted: sql<number>`count(*) filter (where ${artworks.deletedAt} is not null)::int`,
        })
        .from(artworks)
        .where(eq(artworks.categoryId, input.id));
      if (counts.live > 0) {
        const n = counts.live;
        throw new TRPCError({
          code: "CONFLICT",
          message: `${n} ${plural(n, "piece still belongs", "pieces still belong")} here. Move ${plural(n, "it", "them")} to another category first.`,
        });
      }
      if (counts.deleted > 0) {
        const n = counts.deleted;
        throw new TRPCError({
          code: "CONFLICT",
          message: `${n} deleted ${plural(n, "piece still belongs", "pieces still belong")} here. Restore and move ${plural(n, "it", "them")}, or delete ${plural(n, "it", "them")} for good.`,
        });
      }
      await tx.delete(categories).where(eq(categories.id, input.id));
      return { id: input.id };
    }),
  ),

  listPublic: publicProcedure.query(async () =>
    db
      .select({
        id: categories.id,
        slug: categories.slug,
        title: categories.title,
        kind: categories.kind,
        seoTitle: categories.seoTitle,
        seoDescription: categories.seoDescription,
      })
      .from(categories)
      .where(eq(categories.published, true))
      .orderBy(asc(categories.sortOrder), asc(categories.title)),
  ),
});
