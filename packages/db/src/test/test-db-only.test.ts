import { describe, it, expect } from "vitest";
import { assertTestDatabase } from "./test-db-only";

const isolated = { TEST_DB_ISOLATED: "1" };

describe("test setup", () => {
  it("refuses a non-local DATABASE_URL, so a plain `pnpm test` cannot write to production", () => {
    expect(() =>
      assertTestDatabase({ ...isolated, DATABASE_URL: "postgres://u:p@db.example.supabase.com:6543/postgres" })
    ).toThrow(/scripts\/test-db\.sh/);
  });

  it("refuses a run outside scripts/test-db.sh, which may carry a checkout's live keys", () => {
    expect(() => assertTestDatabase({ DATABASE_URL: "postgres://postgres:x@127.0.0.1:5432/postgres" })).toThrow(
      /scripts\/test-db\.sh/
    );
  });

  it("accepts the throwaway database that scripts/test-db.sh starts", () => {
    expect(() =>
      assertTestDatabase({ ...isolated, DATABASE_URL: "postgres://postgres:x@127.0.0.1:55432/postgres" })
    ).not.toThrow();
    expect(() => assertTestDatabase({ ...isolated, DATABASE_URL: "postgres://postgres:x@localhost/postgres" })).not.toThrow();
  });
});
