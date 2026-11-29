import { revalidateForWalls } from "./revalidate";
import { trpc } from "./trpc";

// Refreshes the public site for the paths `buildPaths` derives from every published wall.
// Refreshing a wall that did not change is harmless, missing one is the bug.
export function useRevalidateFor() {
  const utils = trpc.useUtils();
  return (buildPaths: (wallPaths: string[]) => string[]) =>
    revalidateForWalls(async () => (await utils.gallery.paths.fetch()).walls, buildPaths);
}

// Refreshes every public page, for changes the header shows everywhere.
export function useRevalidateAll() {
  const utils = trpc.useUtils();
  return () =>
    revalidateForWalls(
      () => utils.gallery.allPublicPaths.fetch(undefined, { staleTime: 0 }),
      (paths) => paths,
    );
}
