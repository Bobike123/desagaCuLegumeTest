#!/usr/bin/env bash
# Variant B: DB rate limiter repaired (seed/20_experiment_fix_rate_limit.sql already applied) + corrected nginx configs.
set -uo pipefail
cd "$(dirname "$0")/.."
L() { echo "[campaign3 $(date +%H:%M:%S)] $*"; }
db() { docker exec desaga_bench_db psql -U supabase_admin -d postgres -qc "$1"; }
(cd infra && docker compose --profile cdn rm -sf cdn >/dev/null 2>&1)
db "delete from app_rate_limits"
L "limiter-fixed ladder";  RUN_PREFIX=rlfix- node scripts/run.mjs steps 250,500,750,1000,1500
L "scaling 2 apps @1000 (limiter fixed, corrected LB)"; node scripts/run.mjs scaling 1000
(cd infra && docker compose --profile scaling rm -sf lb >/dev/null 2>&1)
L "CDN cache ladder (limiter fixed)"
(cd infra && docker compose --profile cdn up -d --force-recreate cdn >/dev/null 2>&1); sleep 3
RUN_BASE_URL=http://127.0.0.1:3100 RUN_PREFIX=rlfix-cdn- node scripts/run.mjs steps 1000,1500,2500,5000
(cd infra && docker compose --profile cdn rm -sf cdn >/dev/null 2>&1)
L "DONE"
