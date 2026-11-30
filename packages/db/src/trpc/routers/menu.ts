import { eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, publicProcedure } from "../index";
import { db } from "../../client";
import { categories, siteMenu } from "../../schema";
import { menuSchema, resolveMenu, type Menu } from "../../services/site-menu";

const EMPTY_MENU: Menu = { items: [], button: null };

async function readMenu(): Promise<Menu> {
  const row = await db.query.siteMenu.findFirst({ where: eq(siteMenu.id, 1) });
  return row ? ({ items: row.items, button: row.button } as Menu) : EMPTY_MENU;
}

export const menuRouter = router({
  get: protectedProcedure.query(readMenu),

  save: protectedProcedure.input(menuSchema).mutation(async ({ input }) =>
    // Locks the menu row, as categories.delete does, so a linked category can't vanish in between.
    db.transaction(async (tx) => {
      await tx.select({ id: siteMenu.id }).from(siteMenu).where(eq(siteMenu.id, 1)).for("update");
      const wanted = new Set(
        [...input.items, ...(input.button ? [input.button] : [])].flatMap(({ target }) =>
          target.type === "category" ? [target.id] : [],
        ),
      );
      if (wanted.size > 0) {
        const existing = new Set((await tx.select({ id: categories.id }).from(categories)).map((c) => c.id));
        if ([...wanted].some((id) => !existing.has(id))) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "That menu item points at a category that no longer exists.",
          });
        }
      }
      await tx
        .insert(siteMenu)
        .values({ id: 1, items: input.items, button: input.button })
        .onConflictDoUpdate({
          target: siteMenu.id,
          set: { items: input.items, button: input.button, updatedAt: new Date() },
        });
      return input;
    }),
  ),

  public: publicProcedure.query(async () => {
    const [menu, rows] = await Promise.all([
      readMenu(),
      db.select({ id: categories.id, slug: categories.slug, published: categories.published }).from(categories),
    ]);
    return resolveMenu(menu, rows);
  }),
});
