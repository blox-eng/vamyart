import { z } from "zod";

export const MENU_MAX_ITEMS = 4;
export const MENU_LABEL_MAX = 24;
export const MENU_PAGES = ["/", "/about", "/get-a-piece", "/letters/welcome"] as const;

const httpsUrl = z
  .string()
  .url()
  .refine((value) => URL.canParse(value) && new URL(value).protocol === "https:", "Links must use https");

const menuTargetSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("category"), id: z.string().uuid() }),
  z.object({ type: z.literal("page"), path: z.enum(MENU_PAGES) }),
  z.object({ type: z.literal("link"), url: httpsUrl }),
]);

export const menuItemSchema = z.object({
  label: z.string().trim().min(1).max(MENU_LABEL_MAX),
  target: menuTargetSchema,
});

export const menuSchema = z.object({
  items: z.array(menuItemSchema).max(MENU_MAX_ITEMS),
  button: menuItemSchema.nullable(),
});

export type MenuItem = z.infer<typeof menuItemSchema>;
export type Menu = z.infer<typeof menuSchema>;

export interface ResolvedMenuLink {
  label: string;
  url: string;
}

export function wallPath(slug: string): string {
  return slug === "gallery" ? "/gallery/" : `/${slug}/`;
}

export type MenuCategory = { id: string; slug: string; published: boolean };

function resolveItem(item: MenuItem, categories: MenuCategory[]): ResolvedMenuLink | null {
  const { target } = item;
  if (target.type === "page") return { label: item.label, url: target.path };
  if (target.type === "link") return { label: item.label, url: target.url };
  const category = categories.find((c) => c.id === target.id);
  if (!category?.published) return null;
  return { label: item.label, url: wallPath(category.slug) };
}

export function resolveMenu(
  menu: Menu,
  categories: MenuCategory[],
): { links: ResolvedMenuLink[]; button: ResolvedMenuLink | null } {
  return {
    links: menu.items.flatMap((item) => resolveItem(item, categories) ?? []),
    button: menu.button ? resolveItem(menu.button, categories) : null,
  };
}
