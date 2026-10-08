# DeSaga cu Legume — load-test harness

Measures how many concurrent users the architecture holds and what breaks first.
**Results and analysis: [REPORT.md](./REPORT.md).** Raw per-run data: `results/runs.jsonl`, `results/raw/`.

## Safety
* **Never targets production.** The app has no `DATABASE_URL`; it talks to Postgres through
  `@supabase/supabase-js` → PostgREST. The equivalent guard is `scripts/guard.mjs`, which aborts unless
  every target is loopback and no env var mentions `supabase.co`. It runs before every build/seed/run.
* The build is made from a **copy** of the repo in `loadtest/build/app` (the repo itself is never modified);
  `.env*` files are not copied, and the bundle is scanned for `supabase.co`.
* No payment provider exists in the app (checkout is cash-on-delivery); email (Resend) is only used by
  `/api/contact`, which the load profile never calls, and `RESEND_API_KEY` is blanked for the bench app.

## Layout
| path | what |
|---|---|
| `infra/` | docker compose: Postgres 17 + PostgREST + nginx gateway (stand-in for Supabase's Kong) on loopback ports 55432/55321/55301; optional `lb` (2 app instances) and `cdn` (cache experiment) profiles |
| `seed/` | `00_bootstrap.sql` (auth/storage stubs), `05_schema_drift.sql` (**reconstructed** schema missing from the repo's migrations), `10_seed.sql` (deterministic data), `20_experiment_fix_rate_limit.sql` (experiment) |
| `scripts/` | `db-reset.sh`, `seed.sh`, `build-app.sh`, `start-app.sh`, `run.mjs` (orchestrator + sampler), `deps.mjs` (fault injection), `explain.sh`, `campaign*.sh` (the exact batteries that were run), `make-tables.mjs` |
| `k6/mix.js` | the mixed-persona scenario (60/20/10/5/5, think time 1–5 s) |
| `results/` | `runs.jsonl` (one record per run), `tables.md`, `explain.txt`, `raw/` (k6 summaries, samplers, pg_stat_statements dumps, app logs), `batch1-contaminated/` (first attempt, kept for transparency) |

## Rerun
Needs: Docker, Node 22, `curl`, and `loadtest/bin/k6` (v2.3.0 linux-amd64; `bin/` is git-ignored — download from the k6 releases page).
```bash
cd loadtest
npm run setup            # secrets for the bench stack, DB reset + migrations + seed, gateway, production build
npm run test:smoke       # 100 users, ~7 min
npm run test:steps       # 100 → 5000 users, stops at the breaking point (>5 % errors or p95 > 3 s)
npm run test:spike       # 100 → 2000 in 10 s and back
npm run test:soak -- 500 30
npm run test:stress -- 1000
npm run test:scaling -- 1000      # 2 app instances behind nginx
npm run test:deps        # 500 users: +150 ms DB latency, then blocked checkout writes, then integrity checks
npm run explain          # EXPLAIN ANALYZE of the hot queries
npm run tables           # regenerate results/tables.md
npm run infra:down       # remove the bench containers (and their data)
```
Env knobs: `WARMUP_S`, `HOLD_S`, `K6_CORES`, `APP1_CORE`, `DB_CPUS`, `RUN_PREFIX`, `RUN_BASE_URL`.

## Caveats you must know before trusting a number
* **CPU pinning matters.** The reference machine is a 4-core/8-thread laptop; the default layout pins tiers to
  logical CPUs that share physical cores (see `scripts/campaign4.sh` for the isolated layout). Check
  `noise_db_cores_avg` in `runs.jsonl`; discard runs where it is high (the first batch had load average ≈ 20 from other desktop apps).
* The schema in `seed/05_schema_drift.sql` is inferred from the code, not the real DDL.
* Local results are not a production capacity guarantee — see the "What the numbers do and do not prove" section of the report.
