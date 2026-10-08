#!/usr/bin/env bash
# VALIDATION: re-pin tiers to distinct PHYSICAL cores (this CPU is 4 cores / 8 SMT threads; siblings are (0,4)(1,5)(2,6)(3,7)).
# Default layout shares physical cores between tiers (app cpu3 <-> db cpu7, k6 cpu2 <-> db cpu6).
# Isolated layout: k6 {0,4}=P0, app {1}=P1 (cpu5 idle), DB {2,6,3}, PostgREST+gateway {7}. Restored afterwards.
set -uo pipefail
cd "$(dirname "$0")/.."
L() { echo "[campaign4 $(date +%H:%M:%S)] $*"; }
docker update --cpuset-cpus 2,3,6 desaga_bench_db >/dev/null
docker update --cpuset-cpus 7 desaga_bench_rest desaga_bench_gateway >/dev/null
export K6_CORES=0,4 APP1_CORE=1 DB_CPUS=2,3,6
docker exec desaga_bench_db psql -U supabase_admin -d postgres -qc "delete from app_rate_limits" >/dev/null
L "isolated-core ladder (limiter repaired, same as rlfix- ladder)"
RUN_PREFIX=iso- node scripts/run.mjs steps 250,500,750,1000,1500
docker update --cpuset-cpus 6,7 desaga_bench_db >/dev/null
docker update --cpuset-cpus 5 desaga_bench_rest desaga_bench_gateway >/dev/null
L "DONE (cpusets restored to default layout)"
