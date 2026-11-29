const failureListeners = new Set<() => void>();

// The ToastProvider subscribes so a failed website refresh is never silent.
export function onRevalidateFailed(listener: () => void): () => void {
    failureListeners.add(listener);
    return () => {
        failureListeners.delete(listener);
    };
}

const CHUNK_SIZE = 50;

async function revalidateChunk(paths: string[]): Promise<boolean> {
    try {
        // Same-origin call to the studio's own proxy route, which forwards to the
        // website server-to-server with the (server-only) revalidation secret.
        const res = await fetch("/api/revalidate", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ paths }),
        });
        return res.ok;
    } catch {
        return false;
    }
}

export function notifyRevalidateFailed(): void {
    failureListeners.forEach((listener) => listener());
}

// The website takes paths in a comma-joined query string, so long lists go in chunks.
export async function revalidatePaths(paths: string[]): Promise<void> {
    const chunks: string[][] = [];
    for (let i = 0; i < paths.length; i += CHUNK_SIZE) chunks.push(paths.slice(i, i + CHUNK_SIZE));
    // One chunk at a time: every page regenerated reads the database.
    let allOk = true;
    for (const chunk of chunks) {
        if (!(await revalidateChunk(chunk))) allOk = false;
    }
    if (allOk) return;
    // Non-critical for the save itself: ISR picks the change up within the hour.
    console.warn("Revalidation failed for paths:", paths);
    failureListeners.forEach((listener) => listener());
}

// Walls are always read from the studio's own data at refresh time, never guessed:
// if they cannot be read, the refresh is reported as failed.
export async function revalidateForWalls(
    fetchWalls: () => Promise<string[]>,
    buildPaths: (wallPaths: string[]) => string[]
): Promise<void> {
    let walls: string[];
    try {
        walls = await fetchWalls();
    } catch {
        console.warn("Revalidation skipped: could not load the list of walls");
        notifyRevalidateFailed();
        return;
    }
    await revalidatePaths(buildPaths(walls));
}

// Hiding a category or changing its address removes pages from the public list, so
// the list read after the save no longer holds them. Read it before the save (null
// when that fails) and hand it to `revalidateWithBefore` once the save succeeded.
export async function readPathsBefore(fetchPaths: () => Promise<string[]>): Promise<string[] | null> {
    try {
        return await fetchPaths();
    } catch {
        return null;
    }
}

export async function revalidateWithBefore(fetchPaths: () => Promise<string[]>, before: string[] | null): Promise<void> {
    let after: string[];
    try {
        after = await fetchPaths();
    } catch {
        console.warn("Revalidation skipped: could not load the list of pages");
        notifyRevalidateFailed();
        return;
    }
    if (before === null) notifyRevalidateFailed();
    await revalidatePaths([...new Set([...(before ?? []), ...after])]);
}

// A save that throws refreshes nothing.
export async function revalidateAround<T>(fetchPaths: () => Promise<string[]>, save: () => Promise<T>): Promise<T> {
    const before = await readPathsBefore(fetchPaths);
    const saved = await save();
    await revalidateWithBefore(fetchPaths, before);
    return saved;
}
