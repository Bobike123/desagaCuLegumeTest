#!/usr/bin/env bash
# Loads the deterministic dataset into the LOCAL bench DB (container desaga_bench_db).
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/guard.mjs --infra-only
# One shared scrypt hash (same verify cost as per-user hashes; avoids 50k x ~50ms of hashing).
PWHASH=$(node -e "
const {scryptSync}=require('node:crypto');const s='b3nch5alt'.padEnd(32,'0');
console.log('scrypt:v1:'+s+':'+scryptSync(process.env.BENCH_PASSWORD||'Bench#Pass1',s,64).toString('hex'))")
docker exec -i desaga_bench_db psql -U supabase_admin -d postgres -q -v pwhash="$PWHASH" < seed/10_seed.sql
