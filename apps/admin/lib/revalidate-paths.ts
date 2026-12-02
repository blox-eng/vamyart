export function collectionRevalidatePaths(slugs: string[], wallPaths: string[]): string[] {
  return [
    "/",
    ...wallPaths,
    ...wallPaths.flatMap((wall) => slugs.map((s) => `${wall}collections/${s}/`)),
  ];
}

export function pieceRevalidatePaths(
  pieceSlug: string | null,
  collectionSlugs: string[],
  wallPaths: string[],
): string[] {
  const paths = collectionRevalidatePaths(collectionSlugs, wallPaths);
  return pieceSlug ? [...paths, `/gallery/${pieceSlug}/`] : paths;
}
