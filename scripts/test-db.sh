#!/usr/bin/env bash
# Runs a command against a throwaway Postgres with every migration applied.
# Usage: scripts/test-db.sh pnpm --filter <package> test
set -euo pipefail

[ $# -gt 0 ] || { echo "usage: $0 <command...>" >&2; exit 2; }

root="$(cd "$(dirname "$0")/.." && pwd)"
name="art-test-db-$$"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT

docker run -d --name "$name" -e POSTGRES_PASSWORD=test -p 127.0.0.1::5432 postgres:17 >/dev/null
port=$(docker port "$name" 5432/tcp | head -1 | sed 's/.*://')
export DATABASE_URL="postgres://postgres:test@127.0.0.1:$port/postgres"
export NEXT_PUBLIC_SUPABASE_URL=https://test.supabase.co

until psql "$DATABASE_URL" -qAtc 'select 1' >/dev/null 2>&1; do sleep 0.5; done
sleep 1
until psql "$DATABASE_URL" -qAtc 'select 1' >/dev/null 2>&1; do sleep 0.5; done

echo "test database: $DATABASE_URL"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$root/packages/db/scripts/test-bootstrap.sql"
(cd "$root/packages/db" && pnpm exec drizzle-kit migrate)

# Run with a clean environment: the shell may export live keys (Resend, Stripe,
# Buttondown) and the production DATABASE_URL. Tests must never reach them.
# TEST_DB_ISOLATED tells the vitest configs not to reload a checkout's .env.local.
env -i PATH="$PATH" HOME="$HOME" TERM="${TERM:-dumb}" \
  TEST_DB_ISOLATED=1 DATABASE_URL="$DATABASE_URL" NEXT_PUBLIC_SUPABASE_URL="$NEXT_PUBLIC_SUPABASE_URL" \
  "$@"
