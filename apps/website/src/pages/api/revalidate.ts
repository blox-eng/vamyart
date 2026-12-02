import type { NextApiRequest, NextApiResponse } from "next";
import { timingSafeEqual, createHash } from "crypto";
import { normalizeRevalidatePath } from "../../utils/revalidate-path";
import { runLimited } from "../../utils/run-limited";

// Each regeneration reads the database; the pooler drops connections when a whole site regenerates at once.
export const MAX_CONCURRENT_REVALIDATIONS = 3;

function secretsMatch(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const secret = req.headers["x-revalidate-secret"] ?? req.query.secret;
  if (!secretsMatch(String(secret ?? ""), process.env.REVALIDATION_SECRET ?? "")) {
    return res.status(401).json({ error: "Invalid secret" });
  }

  const rawPaths = (req.query.paths as string) ?? "";
  const requested = rawPaths
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);

  if (requested.length === 0) {
    return res.status(400).json({ error: "No paths provided" });
  }

  const normalized = requested.map(normalizeRevalidatePath);
  if (normalized.some((p) => p === null)) {
    return res.status(400).json({ error: "Paths must start with /" });
  }
  const paths = [...new Set(normalized as string[])];

  const failures = await runLimited(paths, MAX_CONCURRENT_REVALIDATIONS, (path) => res.revalidate(path));
  if (failures.length > 0) {
    return res.status(500).json({ error: "Revalidation failed", detail: String(failures[0]) });
  }
  return res.json({ revalidated: true, paths });
}
