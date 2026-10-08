#!/usr/bin/env node
// Orchestrator. usage: node scripts/run.mjs <steps|spike|soak|stress|scaling|one> [args]
//   steps [100,250,...]   load steps, stops climbing at >5% errors or p95 > 3 s
//   one <vus> [name]      a single step
//   spike [from] [to]     jump from -> to in 10 s and back
//   soak <vus> [minutes]  hold <vus> for N minutes (default 30)
//   stress <base>         keep ramping to 4x base
//   scaling <vus>         same step against 2 app instances behind nginx LB
import { spawn, spawnSync, execSync } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT);
mkdirSync('results/raw', { recursive: true });
const sh = (c) => execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PG = (sql) => spawnSync('docker', ['exec', 'desaga_bench_db', 'psql', '-U', 'supabase_admin', '-d', 'postgres', '-AtF', '|', '-c', sql], { encoding: 'utf8' }).stdout.trim();
const memAvailMB = () => Number(/MemAvailable:\s+(\d+)/.exec(readFileSync('/proc/meminfo', 'utf8'))[1]) / 1024;

const DBC = (process.env.DB_CPUS || '6,7').split(',').map(Number);
const K6_CORES = process.env.K6_CORES || '0-2';
const WARMUP_S = Number(process.env.WARMUP_S || 90);
const HOLD_S = Number(process.env.HOLD_S || 300);

// ---------------------------------------------------------------- sampler
let prevStat = null;
function coreBusy() { // per-core busy fraction since previous call (/proc/stat)
  const rows = readFileSync('/proc/stat', 'utf8').split('\n').filter((l) => /^cpu\d+ /.test(l)).map((l) => l.trim().split(/\s+/).slice(1).map(Number));
  const cur = rows.map((r) => ({ idle: r[3] + r[4], total: r.reduce((a, b) => a + b, 0) }));
  const out = prevStat ? cur.map((c, i) => { const dt = c.total - prevStat[i].total; return dt ? +(1 - (c.idle - prevStat[i].idle) / dt).toFixed(3) : 0; }) : cur.map(() => 0);
  prevStat = cur; return out;
}
function startSampler(file) {
  let stop = false; prevStat = null; coreBusy();
  const query = `select count(*) filter (where state='active'), count(*) filter (where state='idle in transaction'), count(*), count(*) filter (where wait_event_type='Lock'), (select count(*) from pg_locks where not granted) from pg_stat_activity where datname='postgres' and backend_type='client backend' and pid<>pg_backend_pid()`;
  const pgAsync = () => new Promise((res) => { const c = spawn('docker', ['exec', 'desaga_bench_db', 'psql', '-U', 'supabase_admin', '-d', 'postgres', '-AtF', '|', '-c', query]); let o = ''; c.stdout.on('data', (d) => { o += d; }); c.on('close', () => res(o.trim())); });
  const loop = async () => {
    while (!stop) {
      const t = Date.now(); const rec = { t };
      const pgP = pgAsync();
      try {
        const m = await (await fetch('http://127.0.0.1:55301/metrics', { signal: AbortSignal.timeout(1500) })).text();
        const g = (k) => Number(new RegExp(`^${k} (\\S+)`, 'm').exec(m)?.[1]);
        rec.pool_max = g('pgrst_db_pool_max'); rec.pool_waiting = g('pgrst_db_pool_waiting'); rec.pool_available = g('pgrst_db_pool_available'); rec.pool_timeouts = g('pgrst_db_pool_timeouts_total');
      } catch { rec.pool_err = 1; }
      try {
        const out = sh("docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}' desaga_bench_db desaga_bench_rest desaga_bench_gateway");
        for (const l of out.split('\n')) { const [n, cpu, mem] = l.split(/\s+/); rec[n.replace('desaga_bench_', '') + '_cpu'] = parseFloat(cpu); rec[n.replace('desaga_bench_', '') + '_mem'] = parseFloat(mem); }
      } catch { /* ignore */ }
      try { rec.k6_rss_mb = Number(sh("ps -C k6 -o rss= | awk '{s+=$1} END {print s/1024}'")); } catch { /* ignore */ }
      rec.cores = coreBusy();
      rec.mem_avail_mb = Math.round(memAvailMB()); rec.load1 = Number(readFileSync('/proc/loadavg', 'utf8').split(' ')[0]);
      const p = await pgP;
      if (p) { const a = p.split('|'); Object.assign(rec, { pg_active: +a[0], pg_idle_tx: +a[1], pg_conns: +a[2], pg_lock_wait: +a[3], pg_ungranted_locks: +a[4] }); }
      appendFileSync(file, JSON.stringify(rec) + '\n');
      await sleep(Math.max(0, 3000 - (Date.now() - t)));
    }
  };
  const done = loop();
  return async () => { stop = true; await done; };
}

function readJsonl(file) { return existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []; }
const peak = (rows, k, fn = Math.max) => { const v = rows.map((r) => r[k]).filter(Number.isFinite); return v.length ? fn(...v) : null; };
const avg = (rows, k) => { const v = rows.map((r) => r[k]).filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

// ---------------------------------------------------------------- app lifecycle
function startApps(n, tag) { for (let i = 1; i <= n; i++) sh(`./scripts/start-app.sh ${i} ${tag}`); }
export function stopApps() { for (const i of [1, 2]) { const f = `build/app${i}.pid`; if (existsSync(f)) { try { process.kill(Number(readFileSync(f, 'utf8'))); } catch { /* gone */ } } } }

// ---------------------------------------------------------------- one k6 run
export async function runK6({ name, env, measureFrom = 0, measureTo = Infinity, baseUrl = process.env.RUN_BASE_URL || 'http://127.0.0.1:3001', apps = 1, restartApps = true, during }) {
  sh('node scripts/guard.mjs');
  if (restartApps) { stopApps(); await sleep(1000); startApps(apps, name); if (apps === 2) sh('cd infra && docker compose --profile scaling up -d lb'); }
  PG('select pg_stat_statements_reset()');
  const samplerFile = `results/raw/${name}-sampler.jsonl`;
  const stopSampler = startSampler(samplerFile);
  const t0 = Date.now();
  const out = `results/raw/${name}-k6.json`;
  const k6 = spawn('sh', ['-c', `ulimit -n 1000000; exec taskset -c ${K6_CORES} ./bin/k6 run --quiet k6/mix.js`], {
    env: { ...process.env, BASE_URL: baseUrl, OUT: out, ...env }, stdio: ['ignore', 'ignore', 'pipe'] });
  let k6err = ''; k6.stderr.on('data', (d) => { k6err += d; });
  let aborted = null;
  const guard = setInterval(() => { if (memAvailMB() < 700) { aborted = 'oom_guard'; k6.kill('SIGKILL'); } }, 2000);
  const hook = during ? during(t0) : Promise.resolve();
  await new Promise((r) => k6.on('close', r));
  clearInterval(guard);
  await hook.catch((e) => console.log('during-hook error', e.message));
  const t1 = Date.now();
  await stopSampler();

  const pgss = PG("select left(regexp_replace(query, '\\s+', ' ', 'g'), 110), calls, round(mean_exec_time::numeric,2), round(total_exec_time::numeric,0), rows from pg_stat_statements where dbid=(select oid from pg_database where datname='postgres') and query not like '%pg_stat%' order by total_exec_time desc limit 15");
  writeFileSync(`results/raw/${name}-pgss.txt`, pgss + '\n');

  const win = (rows) => rows.filter((r) => r.t >= t0 + measureFrom * 1000 && r.t <= Math.min(t1, t0 + measureTo * 1000));
  const sam = win(readJsonl(samplerFile));
  const appRows = [];
  for (let i = 1; i <= apps; i++) appRows.push(...win(readJsonl(`results/raw/app${i}-${name}.jsonl`)));
  const rec = { name, env, aborted, startedAt: new Date(t0).toISOString(), seconds: Math.round((t1 - t0) / 1000), k6err: k6err.slice(0, 400) };
  if (existsSync(out)) {
    const m = JSON.parse(readFileSync(out, 'utf8')).metrics, v = (k) => m[k]?.values;
    const all = v('http_req_duration{phase:measure}') || v('http_req_duration');
    const failed = v('http_req_failed{phase:measure}') || v('http_req_failed');
    const reqs = v('http_reqs{phase:measure}') || v('http_reqs');
    Object.assign(rec, { reqs: reqs?.count, rps: reqs?.rate, p50: all?.med, p95: all?.['p(95)'], p99: all?.['p(99)'], errRate: failed?.rate, journeys: v('journeys_completed')?.count, checkoutsOk: v('checkouts_ok')?.count ?? 0, vusMax: v('vus_max')?.max });
    rec.groups = {};
    for (const k of Object.keys(m).filter((k) => k.startsWith('http_req_duration{phase:measure,grp:'))) {
      const g = k.split('grp:')[1].replace('}', ''), d = m[k].values, f = m[k.replace('duration', 'failed')]?.values;
      rec.groups[g] = { p50: d.med, p95: d['p(95)'], p99: d['p(99)'], err: f?.rate };
    }
    rec.errCounts = Object.fromEntries(['err_timeout_or_conn', 'err_429', 'err_403', 'err_other_4xx', 'err_5xx'].map((k) => [k, v(k)?.count ?? 0]));
    rec.errors = {};
    for (const k of Object.keys(m).filter((k) => k.startsWith('errors_by_status{'))) rec.errors[k.slice(17, -1)] = m[k].values.count;
  }
  Object.assign(rec, {
    app_cpu_avg: avg(appRows, 'cpu'), app_cpu_peak: peak(appRows, 'cpu'), loop_lag_p99_peak: peak(appRows, 'lag_p99'), loop_lag_max: peak(appRows, 'lag_max'), loop_lag_p50_avg: avg(appRows, 'lag_p50'),
    app_rss_mb_peak: (peak(appRows, 'rss') ?? 0) / 1048576, app_heap_mb_peak: (peak(appRows, 'heap') ?? 0) / 1048576,
    db_cpu_avg: avg(sam, 'db_cpu'), db_cpu_peak: peak(sam, 'db_cpu'), rest_cpu_avg: avg(sam, 'rest_cpu'), rest_cpu_peak: peak(sam, 'rest_cpu'), gateway_cpu_peak: peak(sam, 'gateway_cpu'),
    pg_active_peak: peak(sam, 'pg_active'), pg_conns_peak: peak(sam, 'pg_conns'), pg_lock_wait_peak: peak(sam, 'pg_lock_wait'), pg_ungranted_peak: peak(sam, 'pg_ungranted_locks'),
    pool_max: peak(sam, 'pool_max'), pool_waiting_peak: peak(sam, 'pool_waiting'), pool_waiting_avg: avg(sam, 'pool_waiting'), pool_timeouts: peak(sam, 'pool_timeouts'),
    // host noise: busy% on the DB cores (6,7) beyond what the DB container itself reports
    noise_db_cores_avg: avg(sam.filter((r) => r.cores && Number.isFinite(r.db_cpu)).map((r) => ({ n: Math.max(0, DBC.reduce((a, c) => a + r.cores[c], 0) * 100 - r.db_cpu) })), 'n'),
    noise_app_core_avg: avg(sam.filter((r) => r.cores).map((r) => ({ n: r.cores[Number(process.env.APP1_CORE || 3)] * 100 })), 'n'),
    k6_rss_mb_peak: peak(sam, 'k6_rss_mb'), mem_avail_min_mb: peak(sam, 'mem_avail_mb', Math.min), load1_peak: peak(sam, 'load1'),
  });
  appendFileSync('results/runs.jsonl', JSON.stringify(rec) + '\n');
  const f = (x, d = 0) => (x == null ? 'n/a' : x.toFixed(d));
  console.log(`[${name}] vus=${rec.vusMax} rps=${f(rec.rps)} p50=${f(rec.p50)} p95=${f(rec.p95)} p99=${f(rec.p99)} err=${f(rec.errRate * 100, 2)}% | app cpu avg/peak ${f(rec.app_cpu_avg)}/${f(rec.app_cpu_peak)} lag99 ${rec.loop_lag_p99_peak} | db cpu ${f(rec.db_cpu_peak)} rest ${f(rec.rest_cpu_peak)} pool_wait_peak ${rec.pool_waiting_peak} pg_active ${rec.pg_active_peak} | k6 rss ${f(rec.k6_rss_mb_peak)}MB${aborted ? ' ABORTED ' + aborted : ''}`);
  return rec;
}

const isBroken = (r) => r.aborted || !(r.errRate <= 0.05) || !(r.p95 <= 3000);

// ---------------------------------------------------------------- commands
const [cmd, ...args] = process.argv.slice(2);
if (import.meta.url === `file://${process.argv[1]}`) {
  if (cmd === 'steps') {
    const levels = (args[0] || '100,250,500,1000,2500,5000').split(',').map(Number);
    for (const vus of levels) {
      const warm = vus >= 2500 ? Math.max(WARMUP_S, 180) : WARMUP_S;
      const r = await runK6({ name: `${process.env.RUN_PREFIX || ''}step-${vus}`, env: { PROFILE: 'step', TARGET: vus, WARMUP_S: warm, HOLD_S }, measureFrom: warm, measureTo: warm + HOLD_S });
      if (isBroken(r)) { console.log(`BREAKING POINT reached at ${vus} VUs (err ${(r.errRate * 100).toFixed(2)}%, p95 ${r.p95?.toFixed(0)} ms)`); break; }
      await sleep(20000);
    }
  } else if (cmd === 'one') {
    const vus = Number(args[0]); const name = args[1] || `one-${vus}`;
    await runK6({ name, env: { PROFILE: 'step', TARGET: vus, WARMUP_S, HOLD_S }, measureFrom: WARMUP_S, measureTo: WARMUP_S + HOLD_S });
  } else if (cmd === 'spike') {
    await runK6({ name: 'spike', env: { PROFILE: 'spike', SPIKE_FROM: args[0] || 100, SPIKE_TO: args[1] || 2000 } });
  } else if (cmd === 'soak') {
    const vus = Number(args[0]), min = Number(args[1] || 30);
    await runK6({ name: `soak-${vus}`, env: { PROFILE: 'step', TARGET: vus, WARMUP_S: 120, HOLD_S: min * 60 }, measureFrom: 120, measureTo: 120 + min * 60 });
  } else if (cmd === 'stress') {
    const base = Number(args[0]);
    await runK6({ name: `stress-${base}`, env: { PROFILE: 'stress', TARGET: base, WARMUP_S: 120 } });
  } else if (cmd === 'scaling') {
    const vus = Number(args[0]);
    await runK6({ name: `scaling2-${vus}`, env: { PROFILE: 'step', TARGET: vus, WARMUP_S, HOLD_S }, measureFrom: WARMUP_S, measureTo: WARMUP_S + HOLD_S, baseUrl: 'http://127.0.0.1:3100', apps: 2 });
  } else { console.log('unknown command'); process.exit(1); }
  stopApps();
}
