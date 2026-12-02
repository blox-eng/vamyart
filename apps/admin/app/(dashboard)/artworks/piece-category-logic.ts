import { pieceRevalidatePaths } from "../../../lib/revalidate-paths";

export type PieceCategory = {
  id: string;
  title: string;
  kind: "painting" | "photograph";
  published: boolean;
  sortOrder: number;
};

export const EDITION_HINT = "Leave blank for an open edition";

export function defaultCategoryId(categories: PieceCategory[]): string | null {
  const paintings = categories.filter((c) => c.kind === "painting");
  const first = paintings.reduce<PieceCategory | null>((a, c) => (!a || c.sortOrder < a.sortOrder ? c : a), null);
  return first?.id ?? null;
}

export function isPhotograph(categories: PieceCategory[], categoryId: string | null | undefined): boolean {
  return categories.find((c) => c.id === categoryId)?.kind === "photograph";
}

export function categoryButtonLabel(category: Pick<PieceCategory, "title" | "published">): string {
  return category.published ? category.title.trim() : `${category.title.trim()} (hidden)`;
}

export function sizeLabel(photograph: boolean): string {
  return photograph ? "Size" : "Dimensions";
}

// "" is an open edition (null); anything else must be a positive whole number, otherwise undefined.
export function parseEdition(text: string): number | null | undefined {
  const t = text.trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= 1 ? n : undefined;
}

export function printOrNull(text: string | null | undefined): string | null {
  const t = (text ?? "").trim();
  return t === "" ? null : t;
}

// Every published wall is refreshed, so a piece that moves between categories refreshes the old and the new wall.
export function pieceRefreshPaths(pieceSlug: string | null, collectionSlugs: string[]) {
  return (walls: string[]) => pieceRevalidatePaths(pieceSlug, collectionSlugs, walls);
}
