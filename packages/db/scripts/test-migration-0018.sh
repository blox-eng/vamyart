#!/usr/bin/env bash
# Applies 0000-0017, seeds a pre-categories shape, applies 0018 and asserts the backfill.
set -euo pipefail

cd "$(dirname "$0")/.."
MIGRATIONS=migrations

name="art-mig0018-$$"
trap 'docker rm -f "$name" >/dev/null 2>&1 || true' EXIT

docker run -d --name "$name" -e POSTGRES_PASSWORD=test -p 127.0.0.1::5432 postgres:17 >/dev/null
port=$(docker port "$name" 5432/tcp | head -1 | sed 's/.*://')
url="postgres://postgres:test@127.0.0.1:$port/postgres"

until psql "$url" -qAtc 'select 1' >/dev/null 2>&1; do sleep 0.5; done
sleep 1
until psql "$url" -qAtc 'select 1' >/dev/null 2>&1; do sleep 0.5; done

psql "$url" -v ON_ERROR_STOP=1 -q -f scripts/test-bootstrap.sql >/dev/null

apply() { psql "$url" -v ON_ERROR_STOP=1 -q -1 -f "$MIGRATIONS/$1.sql" >/dev/null; }
query() { psql "$url" -v ON_ERROR_STOP=1 -qAt -c "$1"; }

for tag in $(jq -r '.entries[] | select(.idx < 18) | .tag' "$MIGRATIONS/meta/_journal.json"); do
  apply "$tag"
done

query "
insert into collections (slug, title) values ('photography', 'Photography '), ('oils', 'Oils');
insert into artworks (slug, title) values ('test-photo', 'Test Photo'), ('test-oil', 'Test Oil');
insert into artworks (slug, title, deleted_at) values ('old-photo', 'Old Photo', now());
insert into artwork_collections (collection_id, artwork_id)
  select c.id, a.id from collections c join artworks a
    on (c.slug = 'photography' and a.slug in ('test-photo', 'old-photo')) or (c.slug = 'oils' and a.slug = 'test-oil');
" >/dev/null

apply 0018_categories_menu

failed=0
expect() {
  local label=$1 want=$2 got
  got=$(query "$3" 2>&1) || true
  if [ "$got" = "$want" ]; then echo "ok   $label"; else echo "FAIL $label: want '$want', got '$got'"; failed=1; fi
}

cat_of() { echo "select c.slug from artworks a join categories c on c.id = a.category_id where a.slug = '$1'"; }

expect "no piece without a category" 0 "select count(*) from artworks where category_id is null"
expect "live photograph lands in photographs" photographs "$(cat_of test-photo)"
expect "deleted photograph lands in photographs" photographs "$(cat_of old-photo)"
expect "oil lands in gallery" gallery "$(cat_of test-oil)"
expect "photography collection stays live, so its pieces stay on the homepage slider" t "select deleted_at is null from collections where slug = 'photography'"
expect "photography memberships survive" 2 "select count(*) from artwork_collections ac join collections c on c.id = ac.collection_id where c.slug = 'photography'"
expect "oils membership is kept" 1 "select count(*) from artwork_collections ac join collections c on c.id = ac.collection_id where c.slug = 'oils'"
expect "oils collection is live" t "select deleted_at is null from collections where slug = 'oils'"
expect "menu has four items" 4 "select jsonb_array_length(items) from site_menu"
expect "menu button label" "write to maeve" "select button->>'label' from site_menu"
expect "first menu item targets paintings" gallery "select c.slug from site_menu m join categories c on c.id = (m.items->0->'target'->>'id')::uuid"
expect "second menu item targets photographs" photographs "select c.slug from site_menu m join categories c on c.id = (m.items->1->'target'->>'id')::uuid"
expect "paintings keeps today's seo title" "on the wall" "select seo_title from categories where slug = 'gallery'"
expect "category kinds" "gallery:painting photographs:photograph" "select string_agg(slug || ':' || kind, ' ' order by sort_order) from categories"
expect "second site_menu row is rejected" rejected "do \$\$ begin insert into site_menu (id, items) values (2, '[]'); raise exception 'accepted'; exception when check_violation then null; end \$\$; select 'rejected'"
expect "category with pieces cannot be deleted" rejected "do \$\$ begin delete from categories where slug = 'gallery'; raise exception 'accepted'; exception when foreign_key_violation then null; end \$\$; select 'rejected'"

exit $failed
