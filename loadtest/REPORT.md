# DeSaga cu Legume — capacity & bottleneck report

Measured 2026-10-06 on a local, isolated copy (never production). Tool: **k6 v2.3.0**. All numbers below come from
`results/runs.jsonl` / `results/tables.md`; raw data in `results/raw/`. Re-run instructions: [README.md](./README.md).

## 1. Headline

> **On this hardware, with one app process, the system holds ≈ 350 concurrent users within p95 < 200 ms, ≈ 500 within p95 < 1 s, and ≈ 750 within p95 < 3 s. It breaks at 1,000 users.**
> Throughput saturates at ≈ 125–145 req/s (≈ 160 req/s with tiers on isolated physical cores).

("Concurrent users" = active virtual users, each with 1–5 s think time between actions, mixed 60 % browsers / 20 % shoppers / 10 % buyers / 5 % B2B / 5 % admin. Each makes roughly 0.15–0.25 requests/s.)

* **What saturates first: Postgres CPU, seen through the PostgREST connection pool.** From ~350 users the 10-connection pool queues requests (19 waiting at 350 → 185 at 500 → 300+ at 750) while Postgres is pinned at ~190 % of its 2 CPUs. The single Node process reaches 88–91 % CPU only *after* the DB is saturated, so it is the second limit, not the first.
* **Why:** two catalog-listing queries cost **~82 % of all DB time** at 500 users (sequential scan of 20k products + exact count + window, 40–60 ms each, several times per page view). Everything else — login, cart, checkout — is cheap by comparison but queues behind them in the same pool.
* **Failure mode:** slow first (queueing), then timeouts/errors; no crash, no data corruption; recovers by itself (≈ 40–60 s after load drops).
* **Not reached:** 2,500 and 5,000 users. By the stop rule (error > 5 % or p95 > 3 s) the ladder stopped at 1,000. 2,000 and 4,000 users were exercised by the spike and stress runs only.
* **Two real defects found along the way** (§6.1): the DB rate limiter fails on every call, and the repo's SQL does not reproduce the real schema.

## 2. Environment

| | |
|---|---|
| Machine | Intel Core i5-11320H laptop, **4 physical cores / 8 SMT threads** (siblings (0,4)(1,5)(2,6)(3,7)), 15.4 GiB RAM, Linux 7.2.6-arch2, `powersave` governor, on AC. It is a **shared desktop** (browser, Discord, a separate Supabase stack for another project were running). |
| **Load generator on the same machine** | **Yes.** k6 (3 logical CPUs in the main layout, 2 in the isolated one, peak RSS 0.1–1.5 GB) shares the CPU/RAM/cache with the system under test, which skews results (pessimistically for the system, and with extra noise). |
| App | SvelteKit 2 production build (`adapter-node`, Node v22.23.1), **1 instance, 1 logical CPU** (2 instances in the scaling run), `NODE_ENV=production`, default libuv threadpool (4), `SUPABASE_FETCH_TIMEOUT_MS=8000`, `TRUSTED_PROXY=vercel` so each virtual visitor can carry its own `x-real-ip` |
| Data access | `supabase-js` → nginx (stand-in for Supabase's Kong, `/rest/v1`) → **PostgREST 16.2, pool = 10** (`PGRST_DB_POOL`) → Postgres |
| Database | PostgreSQL 17.6 (supabase/postgres image), 2 logical CPUs (3 in the isolated layout), `shared_buffers=1GB`, `max_connections=200`, `pg_stat_statements` on |
| Dataset (deterministic) | 20,000 products (+40,000 images), 50,020 users (one shared scrypt hash — verify cost is identical), 100,000 orders / 300,000 items. DB 748 MB after the runs. |
| Layout (main) | k6 CPUs 0–2 · app CPU 3 · PostgREST+nginx CPU 5 · Postgres CPUs 6,7. **This layout shares physical cores between tiers** (app↔DB, k6↔DB, k6↔PostgREST), see §3.3. |
| Layout (isolated, validation) | k6 {0,4} · app {1} · Postgres {2,3,6} · PostgREST+nginx {7} |
| Mocks | No payment provider exists (checkout is cash-on-delivery only). Resend e-mail is only used by `/api/contact`, never called; key blanked. Nothing left the machine. |

Not the production environment: production is Vercel serverless (+ CDN) → Supabase cloud. See §8.

## 3. Method

### 3.1 Workload (what the code actually does, k6 `k6/mix.js`)
Storefront pages are thin SvelteKit shells; data comes from `/api/*`, so each "page view" = HTML request + the API calls the browser would make (`/api/auth/session`, `/api/products?limit=100[&category=…]`, `/api/products/:id`). Personas by VU number (deterministic):
* **60 % browsers** – home / category / product / search (search is client-side over the loaded list, so it is the same API call), 4–8 views.
* **20 % shoppers** – login, browse, add to cart ×5–8, update cart (PUT), read cart.
* **10 % buyers** – login, browse, add ×3, `/cos` (cart + config + order history), **checkout**, order confirmation.
* **5 % B2B** – the app has **no B2B pricing**; closest real flows: HORECA lead form (`POST /api/horeca`) + **bulk order** (40 lines × 10–50 kg) through checkout.
* **5 % admin** – login, dashboard stats, order list (3 pages + status filter), 2× product view + **product edit (PUT)**.

Think time 1–5 s. Each journey is a new visitor (new IP, new login, new session). Logins happen once per journey, so scrypt cost is realistic, not dominating.

### 3.2 Protocol
Per level: 90 s warm-up (180 s ≥ 2,500) excluded from stats, **5 min measured hold**. Stop climbing at error > 5 % or p95 > 3 s. Soak 30 min; spike 100→2,000 in 10 s; stress ramp to 4× the breaking level; scaling = 2 app instances behind nginx; dependency failure at 500 users. Server side sampled every 3 s: container CPU/RAM, PostgREST pool (`/metrics`: waiting/available), `pg_stat_activity` (active/idle-in-tx/lock-wait), ungranted locks, Node event-loop delay/RSS/heap (a `--import` preload — app code untouched), per-core host CPU. `pg_stat_statements` reset and dumped for every run; `EXPLAIN (ANALYZE, BUFFERS)` on the top queries (`results/explain.txt`).

### 3.3 Data quality — read this before trusting any number
1. **Batch 1 was contaminated and is not used.** My first ladder (100/250/500) ran while the desktop was busy (host load average ≈ 20 vs ≈ 5 clean); the same catalog query averaged 227 ms vs 19 ms with an identical plan. It would have reported a breaking point of 500 users — an artifact. It is kept in `results/batch1-contaminated/` and everything was re-run on a quiet machine. Every run now records `noise_db_cores_avg` (10–20 % on the DB CPUs in the runs below).
2. **Harness bugs found and fixed** (and the affected runs re-done or marked invalid): nginx proxy header buffers too small (`upstream sent too big header` → 502 on HTML pages) and an upstream-keepalive race; the first 2-instance run (`scaling2-1000-INVALID…`, 11 % errors) was caused by this and is excluded. The first soak attempt was killed at 26.9 min by my memory guard when other desktop apps consumed RAM; it was re-run.
3. **SMT confound.** With the main layout the DB and app threads shared physical cores, which depresses both and blurs "which tier saturates first". A validation ladder with tiers on separate physical cores (B2) gave the same conclusions with ~30 % better latency at the knee. Quoted capacity therefore has a range.
4. Single run per data point (no repetitions) — treat differences under ~15–20 % as noise.
5. k6 error-type counters were only added after the main ladder; earlier runs have totals only (the logs show the failures were timeouts and gateway/pool errors).

## 4. Results

### 4.1 Step ladder, app as shipped (main layout) — users vs p95 vs errors vs throughput

| Users | p50 ms | **p95 ms** | p99 ms | **req/s** | **err %** | app CPU % (1 CPU) | DB CPU % (of 200) | pool waiting (peak) | loop lag p99 ms |
|---|---|---|---|---|---|---|---|---|---|
| 100 | 16 | **43** | 81 | 28 | 0.01 | 17 | 31 | 2 | 19 |
| 150 | 22 | **51** | 88 | 42 | 0.00 | 24 | 47 | 4 | 23 |
| 250 | 27 | **83** | 144 | 70 | 0.00 | 45 | 88 | 8 | 34 |
| 350 | 40 | **173** | 285 | 97 | 0.00 | 65 | 123 | 19 | 119 |
| 500 | 327 | **1,012** | 1,594 | 121 | 0.01 | 88 | 164 | 185 | 242 |
| 750 | 1,649 | **2,938** | 4,299 | 128 | 0.04 | 91 | 171 | 317 | 487 |
| **1,000** | 2,532 | **5,949** | 30,000 | 124 | **2.76** | 91 | 155 | 302 | 541 |

(Loop-lag figures have a 10 ms floor from the timer resolution. 2,500 / 5,000 not run: stop rule.)

**Breaking point: 1,000 users** (p95 > 3 s; 750 passes by a hair at 2.94 s). Throughput stops growing at ≈ 500 users: 121 → 128 → 124 req/s. That plateau, with queue depth exploding, is the signature of a saturated shared resource.

### 4.2 Variants of the same ladder

| Users | Rate limiter repaired (B, main layout) p95 / req/s / err | **Isolated physical cores (B2)** p95 / req/s / err |
|---|---|---|
| 250 | 82 ms / 70 / 0.00 % | 77 ms / 70 / 0.00 % |
| 500 | 584 ms / 130 / 0.01 % | **282 ms / 136 / 0.00 %** |
| 750 | 2,602 ms / 142 / 0.01 % | **1,729 ms / 162 / 0.01 %** |
| 1,000 | 5,839 ms / 139 / 4.12 % | 4,480 ms / 159 / 1.79 % |

Same breaking level (1,000) in every variant. On isolated cores the DB used 286/300 % CPU and the pool queue at 750 users was 223 deep while the app was at 82 % → still **DB first, app second**.

### 4.3 Where the time goes (500 users, `pg_stat_statements`, top-15 total = 1.56 M ms)

| share of DB time | mean | what |
|---|---|---|
| **54.5 %** | 61 ms | `GET /api/products?category=…` – page + `count: exact` |
| **27.9 %** | 41 ms | `GET /api/products` (all categories) – page + exact count |
| 6.2 % | 121 ms | admin order list (no filter) |
| 3.3 % / 2.4 % | 51 / 65 ms | cart / checkout RPCs |
| 1.8 % | 1.2 ms | the (failing) rate-limit RPC — 22,927 calls |

`EXPLAIN ANALYZE` (idle DB): catalog list = **Seq Scan on all 20,000 products, ~10–15k rows counted and filtered per request, 35–50 ms**; admin order list = **Seq Scan on 100k orders + sort that spills to disk (external merge, 4 MB), 143–350 ms** (no index on `orders(created_at)`; the status-filtered variant uses `orders_status_created_idx`, 56 ms); customer order history uses its index (0.7 ms). Details in `results/explain.txt`.

Per-endpoint p95 at 500 users: login 2,188 ms (scrypt + ~6 DB calls) ≫ catalog 1,109 · admin_product_put 1,647 (≈ 8 sequential DB calls) · everything else 300–1,000 ms. All endpoints degrade together because they share one pool.

### 4.4 Spike, soak, stress

| Run | Result |
|---|---|
| **Spike** 100 → 2,000 in 10 s, 2 min, back | p95 18.8 s, **12.7 % errors** during the plateau; pool queue 200–300. **Recovery ≈ 40 s** after load dropped to 100 (queue 0, latency normal by +40 s); no restart needed. |
| **Soak** 500 users × 30 min (50 % of breaking level) | p95 997 ms, p99 1.4 s, **0.01 % errors**, 157 req/s. **No leak and no slowdown:** app RSS 455 → 469 MB (heap flat ≈ 110 MB), PG connections flat 11–12 (pool 10 + 1–2), pool wait and loop lag flat. |
| **Stress** ramp to 4,000 users | 34.9 % errors, p95 28 s, throughput capped ≈ 150 req/s. Failure = **queueing → timeouts (8 s fetch timeout; the logs also show HTML error pages returned by the gateway)**; app never crashed (RSS ≤ 510 MB, 0 unhandled errors); **self-recovered** within ≈ 60 s once load fell to 50 users. k6 itself needed 1.5 GB at 4,000 VUs. |

### 4.5 Scaling and tuning experiments @ 1,000 users (each reverted afterwards)

| Experiment | p95 | req/s | err | Verdict |
|---|---|---|---|---|
| baseline (1 app) | 6,717 ms / 5,839 ms (two runs) | 117 / 139 | 3.0 / 4.1 % | |
| **2 app instances** behind nginx | 4,128 ms | 145 | 3.9 % | **+4 % throughput only.** App CPU fell to 56 % each, DB stayed at 196 % → **DB-bound; horizontal app scaling adds ~nothing** |
| PostgREST pool 10 → 30 | 6,878 ms | 118 | 4.7 % | **No gain.** Pool is not the limit; DB CPU is. A bigger pool only moves the queue into Postgres (26 active backends). |
| index `orders(created_at desc)` | 4,886 ms | 133 | 1.4 % | Directionally better (single run, within noise), consistent with the EXPLAIN |
| **CDN-style cache** (nginx honouring the app's own `Cache-Control: public, max-age=60`) | **2,030 ms** | **251** | 1.5 % | **Throughput ×1.8, p50 20 ms, DB CPU 195 → 111 %.** Breaks at 1,500 (5.3 % err). Next limit becomes the single Node core (87–91 %). |

### 4.6 Dependency failure @ 500 users (`results/deps-events.log`, `deps-integrity.json`)
Phase A: +150 ms (±30) DB network latency for 2 min. Phase B: checkout write path blocked for ~100 s by a table lock (stand-in for "payment timeout" — the app has no payment provider; the real analogue is `place_order` hanging).
* **User-visible behaviour:** checkout returned **HTTP 500 with a clear Romanian message + `requestId`** ("Nu am putut finaliza comanda. Încearcă din nou.") — good. **But** read endpoints took >30 s (client abort) during the latency phase, because handlers chain 3–5 sequential DB calls with an 8 s timeout *each* and there is no overall request deadline. During the lock, **browsing stayed up but login timed out in one of the two runs I made** (the earlier run is in `results/batch1-contaminated/`; it succeeded there) — hung checkout connections occupy the shared 10-connection pool, so a checkout stall degrades the whole site (no bulkhead).
* **Recovery:** first probe after release (+~1 min) succeeded: login 200, checkout 201, catalog 200.
* **Overall:** 3.1 % errors, p95 12.9 s, pool queue peak 997.
* **Integrity after the run — no corruption:** 1,100 orders created; 0 orders without items; 0 total mismatches; 0 negative stock; 0 duplicate idempotency keys; 0 orphan items. **19 "ghost orders"**: committed in the DB while the client saw an error/timeout (1,081 acknowledged vs 1,100 created). The required idempotency key makes a retry safe, but users can believe an order failed when it exists — the confirmation page / "my orders" must be the source of truth.

## 5. What saturated first — evidence
| Candidate | Evidence | Verdict |
|---|---|---|
| **Postgres CPU** | 190 %+ of 2 CPUs (286/300 isolated) from 500 users; throughput plateau; adding app instances or pool slots changes nothing; caching reads cuts it and raises throughput 80 % | **First limit** |
| DB connection pool | queue 19 → 185 → 300+ (peak 997 under fault); but pool×3 did not help | Symptom of the CPU limit |
| Locks | `pg_lock_wait` / ungranted locks ≈ 0 in all load runs (only the deliberate lock in §4.6) | Not a factor |
| Node CPU / event loop | 65 % at 350 → 88–91 % at 500+; loop-lag p99 up to 0.5 s | **Second limit** (becomes first once reads are cached) |
| Memory | app ≤ 510 MB, flat in soak; PostgREST ~40 MB; DB ≈ 0.8 GB | Not a factor |
| Postgres connections | 11–12 of 200 | Not a factor |

## 6. Architectural bottleneck analysis (ranked by measured impact)

1. **Catalog listing does a full scan + exact count per request, and does ~5 round-trips** (`category` lookup, products with `count:'exact'`, category map, images map; `/api/products` also fetches the allowed-category ids). ≈ 82 % of DB time at 500 users. Also `limit=100` is all the storefront ever loads: with 20k products, **"search" only searches the first 100 items** (functional gap). *(Impact scales with catalog size — see §8.)*
2. **Per-request fixed DB overhead.** Every `/api` call does a rate-limit RPC; every authenticated request does a session RPC, and every authenticated page view an *insert* into `user_activity_events`. Trivial calls (`/api/auth/session`, `/api/config`, cart reads) therefore cost 2–3 DB round-trips and show 8 ms → 600 ms → 1.8 s p95 as the pool saturates. No in-process caching of sessions/config/categories.
3. **Login = scrypt on the single Node core + ~6 sequential DB calls.** p95 100 → 371 → 2,188 ms at 100 / 350 / 500 users; the slowest endpoint at every level. Sets the ceiling for login storms (a spike of buyers/admins logging in).
4. **Admin order list** — `orders` has no `created_at` index, so every unfiltered page is a seq-scan + disk-spilling sort of the whole table (143–350 ms at 100k orders, growing linearly), plus an exact count; deep pages are worse (offset pagination).
5. **Admin product edit** = ~8 sequential DB calls (category ensure, update, stock RPC, delete+insert images, 3 reads); highest p95 of the write paths.
6. **Single shared pool, no bulkhead, no request deadline** (§4.6): one slow dependency stalls everything; failures surface as HTTP 400 for read errors ("Nu am putut încărca produsele") — monitors will classify server faults as client errors.
7. **Unbounded growth:** `user_activity_events` (195k rows after ~1 h of test, no index, no retention job — pg_cron cleans sessions, rate limits, auth/security logs, carts, idempotency keys, not this table); `app_rate_limits` is only purged daily at 03:00 with one row per IP per scope (≈ 17k live rows in the test).
8. **No public-page caching locally.** The API declares `public, max-age=60, s-maxage=60` on the catalog list and `/api/config`; `GET /api/products/:id` sets no cache header in the code, and I did not inspect cache headers on the HTML pages. Verify what the CDN really caches in production (§7).

### 6.1 Defects discovered (not performance, but they invalidate assumptions)
* **`consume_rate_limits` fails on every call** (`42702: column reference "key" is ambiguous` — OUT parameter `key` vs `ON CONFLICT (key)`) in `supabase/apply_missing_cloud_migrations.sql`. The app then silently falls back to **per-process in-memory limits** (one warning log) and wastes a failing RPC per request. On serverless that means effectively no global rate limiting. **Verify immediately against your real DB**: `select * from consume_rate_limits('[{"key":"probe","limit":5,"window_seconds":60}]')` — if it errors, production has the same problem. A fix (`ON CONFLICT ON CONSTRAINT app_rate_limits_pkey` + `#variable_conflict use_column`) is in `seed/20_experiment_fix_rate_limit.sql`; with it the ladder was equal or slightly *better* (500 users: p95 584 ms vs 1,012 ms; single runs).
* **The repo's SQL cannot rebuild the app's DB.** `products.measure_unit`, `products.promotion_label`, tables `product_images` and `user_activity_events` exist only in the cloud DB (added by hand), the category CHECK still allows `de-sezon`/`la-borcan` only, and the migrations need `auth.*`/`storage.*` objects. I reconstructed the missing parts (`seed/05_schema_drift.sql`) — **an assumption**: the real tables may have different indexes.

## 7. Scaling recommendations tied to the measurements

| # | Change | Expected effect | How to verify |
|---|---|---|---|
| 1 | **Cache the public catalog at the CDN / in-process** (confirm `s-maxage` is actually honoured on Vercel; consider ISR for category pages; add `stale-while-revalidate`; cache `/api/products/:id` too) | Measured with a cache emulation: throughput ×1.8, p50 20 ms, DB CPU −40 %; last passing level moves from 750 to 1,000 users (it still breaks before 1,500; 1,250 was not tested) | Check `x-vercel-cache` hit ratio in production; rerun `npm run test:steps` through the `cdn` profile |
| 2 | **Fix the catalog query:** drop `count: 'exact'` (use `planned`/`estimated` or a cached count, or no total), fetch categories once at boot, one query joining images (or `product_images` aggregated), keyset pagination; partial index matching the filter (`(category_id, created_at desc) where deleted_at is null and status in (…)`) | Removes the ≈ 82 % DB-time item: expect catalog calls from 40–60 ms to ~1–3 ms and DB CPU/request down by an order of magnitude | `npm run explain` (Seq Scan → Index Scan, no count over 10k rows); `pg_stat_statements` top-2 share; rerun ladder |
| 3 | **Fix the rate-limiter SQL** (§6.1) and decide whether to keep it in Postgres. If kept: expect ~1 extra write per API request — move to Redis/Upstash or Vercel's firewall rate limiting; keep Postgres for login-lockout only | Restores global limits; removes a wasted RPC per request | The probe call above; `app_rate_limits` row churn in `pg_stat_user_tables` |
| 4 | **Session cache** (LRU 15–30 s keyed by token hash) and **async/batched activity logging** (or drop `PAGE_VIEW` rows) | Removes 1–2 DB round-trips from every authenticated request | `pg_stat_statements` calls/s of `resolve_session` and `user_activity_events` inserts |
| 5 | **Index `orders(created_at desc)`** (+ keyset pagination, no exact count) for the admin list; add retention for `user_activity_events` | Admin order list 143–350 ms → ~1 ms; stops linear growth | `EXPLAIN ANALYZE`; ladder `admin_orders` p95 |
| 6 | **Pool sizing:** don't just raise `PGRST_DB_POOL` (no gain measured). Size to Postgres cores (≈ 2–3× cores); put checkout/login behind their own pool or a concurrency cap (bulkhead) and add an overall per-request deadline (e.g. 5 s) instead of 8 s per call | Stops a stalled checkout starving browsing; bounded latency under faults | `deps` run: browsing/login stay up while checkout is blocked |
| 7 | **More DB capacity before more app instances.** Measured: 2 app instances = +4 %. A larger Supabase compute tier / a read replica for catalog+order reads helps only after #1–#2 (reads are the load) | Throughput scales with DB CPU, not app count | `test:scaling` again after #1–#2; watch DB CPU vs app CPU |
| 8 | **Horizontal app scaling** after #1–#2 (the Node core is the next limit: 87–91 % at ≈ 250 req/s with cached reads); on Vercel this is automatic but multiplies DB connections → use Supabase's pooler | ~Linear until the DB is hit again | scaling run with the `cdn` profile |
| 9 | **Queue/async heavy writes**: B2B bulk orders (40+ lines) and any e-mail/notification | Moves long transactions off the request path (they hold row locks on `products`) | lock-wait metrics + `place_order` p95 under bulk-heavy mix |
| 10 | Return **5xx/503 + Retry-After** for dependency failures instead of 400; surface "order may have been created" after a timeout | Correct alerting; fewer duplicate-order worries | fault-injection run |

## 8. What the numbers do and do not prove
**They show:** relative bottlenecks and their ordering; that read queries on the catalog dominate DB time at this data size; that the app scales poorly horizontally *until* the DB is relieved; that overload degrades gracefully (queueing, no corruption, self-recovery); the two defects in §6.1.

**They do not prove production capacity:**
* **Hardware/stack differ.** Laptop CPU, shared with k6 and a desktop; Postgres had 2–3 logical CPUs; nginx+PostgREST replace Supabase's gateway/pooler; no network latency app↔DB (the real app runs in `dub1`, "single-digit ms" per `svelte.config.js`). A larger Supabase tier moves the knee; Vercel runs many app instances in parallel (my 1-instance Node limit is not production's).
* **Dataset is the one requested (20k products).** If the real catalog has a few hundred products, the catalog queries are far cheaper and the knee moves up a lot — measure with the real row counts. Conversely, the cost grows with catalog size.
* **No CDN in the main runs.** Production's CDN may already absorb catalog GETs; the cache experiment is an optimistic emulation (a handful of distinct catalog URLs, near-100 % hit after warm-up; `/api/products/:id` has no cache header in the code and was effectively uncached, and HTML pages were passed through).
* **Synthetic behaviour:** k6 does not run browser JS; think-time/journey mix is my model; B2B pricing doesn't exist in the app so B2B is modelled as lead form + bulk order; per-journey fresh IPs avoid the per-IP rate limit that real shared IPs (offices, mobile carriers) would hit.
* **Reconstructed schema** (§6.1) and **single runs** (±15–20 %); the main layout shares physical cores (validation shows ≈ 30 % better latency at the knee with isolation); the first batch was discarded for host noise.
* **Not tested:** 2,500 / 5,000-user steady states (stopped by the rule), Supabase Storage/image upload, `/api/contact` (Resend), real browsers, multi-region, long-term DB growth beyond ~1 h.

## 9. Reproducing
See [README.md](./README.md). The exact batteries are in `scripts/campaign.sh` … `campaign4.sh`; `results/runs.jsonl` has one record per run; `results/tables.md` is generated from it.
