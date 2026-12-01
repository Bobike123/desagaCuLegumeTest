#!/usr/bin/env bash
# Destroys and rebuilds the LOCAL bench database (container desaga_bench_db only),
# then applies bootstrap + the repo's migrations + the "missing cloud migrations" bundle.
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/guard.mjs --infra-only
SUP=../supabase
( cd infra && docker compose down -v --remove-orphans >/dev/null 2>&1 || true; docker compose up -d db >/dev/null )
for i in $(seq 1 60); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' desaga_bench_db 2>/dev/null)" = healthy ] && break; sleep 2
done
# stdout (result rows) is discarded; only stderr is inspected, minus NOTICEs.
psqlx() { docker exec -i desaga_bench_db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q "$@" 2>&1 >/dev/null | grep -v 'NOTICE' || true; }
for f in seed/00_bootstrap.sql $SUP/migrations/20260619000000_reproducible_schema.sql $SUP/migrations/20260619000100_admin_panels_patch.sql $SUP/migrations/20260620_guest_checkout.sql seed/05_schema_drift.sql $SUP/apply_missing_cloud_migrations.sql; do
  echo "== applying $f"; out=$(psqlx < "$f"); [ -n "$out" ] && { echo "$out"; echo "FAILED on $f"; exit 1; } || true
done
docker exec desaga_bench_db psql -U supabase_admin -d postgres -qc "create extension if not exists pg_stat_statements;"
set -a; source infra/.env; set +a
docker exec desaga_bench_db psql -U supabase_admin -d postgres -qc "alter role authenticator with password '$BENCH_PG_PASSWORD'; grant usage on schema public to anon, authenticated, service_role;"
echo "schema ready"
