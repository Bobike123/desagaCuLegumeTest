#!/usr/bin/env node
// Dependency-failure run at N users (default 500), bench stack only.
//  phase A (t+120..+240s of hold): +150 ms network latency on the DB container (tc netem)
//  phase B (t+300..+410s): the checkout write path is blocked ("payment timeout" stand-in:
//          the app has NO payment provider - checkout is cash-on-delivery - so the closest
//          real dependency stall is place_order hanging on a locked products table;
//          the app's 8 s Supabase fetch timeout then fires)
// Afterwards: data-integrity queries + probe of the user-facing error messages.
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { runK6 } from './run.mjs';

const VUS = Number(process.argv[2] || 500);
const WARM = 90, HOLD = 540;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PGQ = (sql) => spawnSync('docker', ['exec', 'desaga_bench_db', 'psql', '-U', 'supabase_admin', '-d', 'postgres', '-AtF', '|', '-c', sql], { encoding: 'utf8' }).stdout.trim();
const netem = (on) => spawnSync('docker', ['run', '--rm', '--net', 'container:desaga_bench_db', '--cap-add', 'NET_ADMIN', 'alpine:3', 'sh', '-c',
  on ? 'apk add -q iproute2 >/dev/null 2>&1; tc qdisc replace dev eth0 root netem delay 150ms 30ms' : 'apk add -q iproute2 >/dev/null 2>&1; tc qdisc del dev eth0 root 2>/dev/null; true'], { encoding: 'utf8' });
const log = (m) => { console.log(`[deps ${new Date().toISOString().slice(11, 19)}] ${m}`); appendFileSync('results/deps-events.log', m + '\n'); };

async function probe(label) {
  const t = Date.now();
  const login = await fetch('http://127.0.0.1:3001/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:3001', 'x-real-ip': '10.250.0.1' }, body: JSON.stringify({ identity: 'user49999@bench.test', password: 'Bench#Pass1' }), signal: AbortSignal.timeout(30000) }).catch((e) => ({ status: 'ERR ' + e.message, headers: { get: () => null } }));
  const cookie = (login.headers.get?.('set-cookie') || '').split(';')[0];
  const body = { items: [{ productId: 101, quantity: 1 }], fullName: 'Probe', phone: '0700000000', deliveryMethod: 'PICKUP', idempotencyKey: crypto.randomUUID() };
  const r = await fetch('http://127.0.0.1:3001/api/checkout', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:3001', 'x-real-ip': '10.250.0.2', cookie }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) }).then(async (x) => `${x.status} ${(await x.text()).slice(0, 160)}`).catch((e) => 'CLIENT-ERR ' + e.message);
  const c = await fetch('http://127.0.0.1:3001/api/products?category=fructe&limit=5', { headers: { 'x-real-ip': '10.250.0.3' }, signal: AbortSignal.timeout(30000) }).then(async (x) => `${x.status} ${(await x.text()).slice(0, 120)}`).catch((e) => 'CLIENT-ERR ' + e.message);
  log(`PROBE ${label} (${Date.now() - t} ms) login=${login.status} | checkout -> ${r} | catalog -> ${c}`);
}

const during = (t0) => (async () => {
  const at = async (sec) => { const w = t0 + sec * 1000 - Date.now(); if (w > 0) await sleep(w); };
  await at(WARM + 120); log('PHASE A start: +150ms DB latency'); netem(true);
  await at(WARM + 160); await probe('latency');
  await at(WARM + 240); netem(false); log('PHASE A end');
  await at(WARM + 300); log('PHASE B start: block checkout writes (lock products 100 s)');
  const lock = spawn('docker', ['exec', 'desaga_bench_db', 'psql', '-U', 'supabase_admin', '-d', 'postgres', '-c', 'begin; lock table public.products in share row exclusive mode; select pg_sleep(100); commit;'], { stdio: 'ignore' });
  await at(WARM + 330); await probe('blocked');
  await at(WARM + 410); lock.kill(); log('PHASE B end (lock released)');
  await at(WARM + 470); await probe('recovered');
})();

const before = PGQ('select coalesce(max(order_id),0) from orders');
const maxBefore = Number(before);
const rec = await runK6({ name: `deps-${VUS}`, env: { PROFILE: 'step', TARGET: VUS, WARMUP_S: WARM, HOLD_S: HOLD }, measureFrom: WARM, measureTo: WARM + HOLD, during });
netem(false);
const q = (s) => PGQ(s.replaceAll('$MAX', maxBefore));
const report = {
  orders_created: Number(q('select count(*) from orders where order_id > $MAX')),
  checkouts_acked_201: rec.checkoutsOk,
  orders_without_items: Number(q('select count(*) from orders o where order_id > $MAX and not exists (select 1 from order_items i where i.order_id=o.order_id)')),
  total_mismatch: Number(q('select count(*) from orders where order_id > $MAX and total_amount <> subtotal_amount + shipping_amount + tax_amount - discount_amount')),
  negative_stock: Number(q('select count(*) from products where stock_quantity < 0')),
  duplicate_idempotency: Number(q('select count(*) from (select user_id, idempotency_key from orders where idempotency_key is not null group by 1,2 having count(*)>1) x')),
  orphan_items: Number(q('select count(*) from order_items i where not exists (select 1 from orders o where o.order_id=i.order_id)')),
};
report.ghost_orders = report.orders_created - report.checkouts_acked_201; // committed but the client saw an error / timeout
appendFileSync('results/deps-integrity.json', JSON.stringify({ at: new Date().toISOString(), vus: VUS, ...report }) + '\n');
console.log('INTEGRITY', JSON.stringify(report));
