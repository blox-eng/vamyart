// The shell that runs these tests may export the production DATABASE_URL, and
// several tests rewrite the site menu and categories. Only the throwaway
// database from scripts/test-db.sh is allowed.
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);

export function assertTestDatabase(env: Record<string, string | undefined>) {
  let host = "";
  try {
    host = new URL(env.DATABASE_URL ?? "").hostname;
  } catch {}
  if (env.TEST_DB_ISOLATED !== "1" || !LOCAL_HOSTS.has(host)) {
    throw new Error(
      `db tests refuse DATABASE_URL host "${host || "(none)"}". Run them through scripts/test-db.sh, for example: scripts/test-db.sh pnpm --filter @vamy/db exec vitest run`
    );
  }
}

assertTestDatabase(process.env);
