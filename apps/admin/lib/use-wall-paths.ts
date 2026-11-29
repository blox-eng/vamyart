import { trpc } from "./trpc";

// Every published wall: refreshing a wall that did not change is harmless, missing one is the bug.
export function useWallPaths(): string[] {
  const { data } = trpc.gallery.paths.useQuery();
  return data?.walls ?? ["/gallery/"];
}
