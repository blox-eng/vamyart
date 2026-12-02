import { readPathsBefore, revalidateAround, revalidateForWalls, revalidateWithBefore } from "./revalidate";
import { trpc } from "./trpc";

// Refreshes the public site for the paths `buildPaths` derives from every published wall.
// Refreshing a wall that did not change is harmless, missing one is the bug.
export function useRevalidateFor() {
  const utils = trpc.useUtils();
  return (buildPaths: (wallPaths: string[]) => string[]) =>
    revalidateForWalls(async () => (await utils.gallery.paths.fetch()).walls, buildPaths);
}

// Refreshes every public page that was public before or after a save, for changes the
// header shows everywhere or that hide or move pages. `around` wraps a save; `before`
// and `after` fit react-query's onMutate and onSuccess.
export function useRevalidateAround() {
  const utils = trpc.useUtils();
  const fetchPaths = () => utils.gallery.allPublicPaths.fetch(undefined, { staleTime: 0 });
  return {
    around: <T,>(save: () => Promise<T>) => revalidateAround(fetchPaths, save),
    before: () => readPathsBefore(fetchPaths),
    after: (before: string[] | null) => revalidateWithBefore(fetchPaths, before),
  };
}
