import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Load .env.local from repo root so DATABASE_URL is available in tests,
    // except under scripts/test-db.sh, which must never see a checkout's live keys.
    envDir: process.env.TEST_DB_ISOLATED ? "./scripts/empty-env" : "../../",
    // Test files share one database (seeded categories, the single menu row).
    fileParallelism: false,
    setupFiles: ["./src/test/test-db-only.ts", "./src/test/no-real-email.ts"],
  },
});
