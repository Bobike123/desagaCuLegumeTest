#!/usr/bin/env bash
# usage: start-app.sh <instance 1|2> [tag]   -> app on :300<instance>, pinned to core 2+<instance>
set -euo pipefail
cd "$(dirname "$0")/.."
N=${1:-1}; TAG=${2:-run}
node scripts/guard.mjs
set -a; source infra/.env; set +a
if [ "$N" = 1 ]; then CORE=${APP1_CORE:-3}; else CORE=${APP2_CORE:-4}; fi; PORT=$((3000+N))
mkdir -p results/raw
[ -f build/app$N.pid ] && kill $(cat build/app$N.pid) 2>/dev/null || true; sleep 1
BENCH_APP_ID=BENCH_APP_$N \
ORIGIN=http://127.0.0.1:3001 NODE_ENV=production PORT=$PORT HOST=127.0.0.1 \
TRUSTED_PROXY=vercel SECURITY_ENFORCE_HTTPS=false \
SUPABASE_FETCH_TIMEOUT_MS=${SUPABASE_FETCH_TIMEOUT_MS:-8000} \
PUBLIC_SUPABASE_URL=http://127.0.0.1:55321 \
BENCH_MONITOR_FILE=$PWD/results/raw/app$N-$TAG.jsonl \
NODE_OPTIONS="--import $PWD/scripts/node-monitor.mjs" \
RESEND_API_KEY= \
nohup taskset -c $CORE node build/app/build/index.js > results/raw/app$N-$TAG.log 2>&1 &
echo $! > build/app$N.pid
for i in $(seq 1 30); do curl -sf -m 2 http://127.0.0.1:$PORT/api/ping >/dev/null && { echo "app$N up on :$PORT (core $CORE, pid $(cat build/app$N.pid))"; exit 0; }; sleep 1; done
echo "app$N failed to start"; tail -20 results/raw/app$N-$TAG.log; exit 1
