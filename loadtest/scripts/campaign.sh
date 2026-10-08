#!/usr/bin/env bash
# Full campaign, sequential and self-adapting: the breaking point found by the step ladder
# parameterises soak (50%), stress (ramp to 4x) and scaling. Experiments are labelled and reverted.
set -uo pipefail
cd "$(dirname "$0")/.."
L() { echo "[campaign $(date +%H:%M:%S)] $*"; }
db() { docker exec desaga_bench_db psql -U supabase_admin -d postgres -qc "$1"; }
set_pool() { sed -i "s/^PGRST_DB_POOL=.*/PGRST_DB_POOL=$1/" infra/.env; (cd infra && docker compose up -d rest >/dev/null 2>&1; sleep 4; docker compose restart gateway >/dev/null 2>&1; sleep 2); }
last_ok() { node -e "const r=require('fs').readFileSync('results/runs.jsonl','utf8').trim().split('\n').map(JSON.parse).filter(r=>r.name.startsWith('step-'));
  const ok=r.filter(x=>!x.aborted&&x.errRate<=0.05&&x.p95<=3000);const bad=r.find(x=>x.aborted||!(x.errRate<=0.05)||!(x.p95<=3000));
  console.log(JSON.stringify({ok:ok.length?ok[ok.length-1].vusMax:0,brk:bad?bad.vusMax:0}))"; }

L "step ladder";  node scripts/run.mjs steps 100,150,250,350,500,750,1000,1500,2500,5000
read OKV BRK < <(node -e "const j=JSON.parse(process.argv[1]);console.log(j.ok,j.brk)" "$(last_ok)")
L "last passing level=$OKV breaking level=$BRK"
[ "$BRK" -gt 0 ] || BRK=5000
SOAK=$((BRK/2)); L "spike";  node scripts/run.mjs spike 100 2000
L "soak $SOAK x 30min";  node scripts/run.mjs soak $SOAK 30
L "stress base $BRK";    node scripts/run.mjs stress $BRK
L "scaling: 1 app vs 2 apps @ $BRK"; node scripts/run.mjs one $BRK base-$BRK; node scripts/run.mjs scaling $BRK
L "EXPERIMENT pool=30 @ $BRK"; set_pool 30; node scripts/run.mjs one $BRK exp-pool30-$BRK; set_pool 10
L "EXPERIMENT orders(created_at) index @ $BRK"; db "create index if not exists bench_orders_created_idx on orders(created_at desc)"; db "analyze orders"
node scripts/run.mjs one $BRK exp-ordersidx-$BRK; db "drop index if exists bench_orders_created_idx"
L "dependency failure @500"; node scripts/deps.mjs 500
L "DONE"
