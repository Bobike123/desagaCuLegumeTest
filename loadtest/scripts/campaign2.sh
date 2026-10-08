#!/usr/bin/env bash
# Follow-up: soak rerun (previous one was killed by the host-memory guard at 26.9 min) + CDN-cache experiment.
set -uo pipefail
cd "$(dirname "$0")/.."
L() { echo "[campaign2 $(date +%H:%M:%S)] $*"; }
L "soak 500 x 30min"; node scripts/run.mjs soak 500 30
L "EXPERIMENT CDN cache ladder"
(cd infra && docker compose --profile cdn up -d cdn >/dev/null 2>&1); sleep 3
RUN_BASE_URL=http://127.0.0.1:3100 RUN_PREFIX=cdn- node scripts/run.mjs steps 1000,1500,2500,5000
(cd infra && docker compose --profile cdn rm -sf cdn >/dev/null 2>&1)
L "DONE"
