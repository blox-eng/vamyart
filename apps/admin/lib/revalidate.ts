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

// The website takes paths in a comma-joined query string, so long lists go in chunks.
export async function revalidatePaths(paths: string[]): Promise<void> {
    const chunks: string[][] = [];
    for (let i = 0; i < paths.length; i += CHUNK_SIZE) chunks.push(paths.slice(i, i + CHUNK_SIZE));
    const results = await Promise.all(chunks.map(revalidateChunk));
    if (results.every(Boolean)) return;
    // Non-critical for the save itself: ISR picks the change up within the hour.
    console.warn("Revalidation failed for paths:", paths);
    failureListeners.forEach((listener) => listener());
}
