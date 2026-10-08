// Builds markdown tables for the report from results/runs.jsonl (never retype numbers by hand).
import { readFileSync, writeFileSync } from 'node:fs';
const runs = readFileSync('results/runs.jsonl', 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const f = (x, d = 0) => (x == null || Number.isNaN(x) ? 'n/a' : Number(x).toFixed(d));
const row = (r) => `| ${r.name} | ${r.vusMax ?? 'n/a'} | ${f(r.p50)} | ${f(r.p95)} | ${f(r.p99)} | ${f(r.rps)} | ${f(r.errRate * 100, 2)} | ${f(r.app_cpu_avg)} | ${f(r.db_cpu_avg)} | ${f(r.rest_cpu_avg)} | ${f(r.pool_waiting_peak)} | ${f(r.loop_lag_p99_peak)} | ${f(r.noise_db_cores_avg)} |`;
const head = '| run | VUs | p50 ms | p95 ms | p99 ms | req/s | err % | app CPU % (1 core=100) | DB CPU % (2 cores=200) | PostgREST CPU % | pool waiting (peak) | loop lag p99 ms (peak, 10 ms floor) | host noise on DB cores % |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|';
const sections = [
  ['A. Step ladder, app as shipped (DB rate limiter failing -> in-memory fallback), 1 app instance, no CDN', (r) => /^step-/.test(r.name)],
  ['B. Step ladder with the DB rate limiter repaired (experiment), 1 app instance, no CDN', (r) => /^rlfix-step-/.test(r.name)],
  ['B2. Same ladder with tiers on isolated PHYSICAL cores (validation; DB has 3 threads, so DB CPU max = 300)', (r) => /^iso-step-/.test(r.name)],
  ['C. Spike / soak / stress (as shipped)', (r) => /^(spike|soak-500$|stress)/.test(r.name)],
  ['D. Scaling and tuning experiments @ 1000 users', (r) => /^(base-1000|scaling2-1000|exp-)/.test(r.name)],
  ['E. CDN-cache experiment (limiter repaired; nginx honouring the app\'s Cache-Control)', (r) => /^rlfix-cdn-/.test(r.name)],
  ['F. Dependency failure @ 500 users', (r) => /^deps-/.test(r.name)],
];
let out = '';
for (const [title, pred] of sections) {
  const rs = runs.filter(pred); if (!rs.length) continue;
  out += `### ${title}\n\n${head}\n${rs.map(row).join('\n')}\n\n`;
}
out += '### Per-endpoint-group p95 (ms) at selected steps\n\n';
const sel = runs.filter((r) => /^step-(100|350|500|750|1000)$/.test(r.name));
const groups = [...new Set(sel.flatMap((r) => Object.keys(r.groups || {})))];
out += `| group | ${sel.map((r) => r.name).join(' | ')} |\n|---|${sel.map(() => '---').join('|')}|\n`;
for (const g of groups) out += `| ${g} | ${sel.map((r) => f(r.groups?.[g]?.p95)).join(' | ')} |\n`;
out += '\n### Error types (whole run, counts)\n\n';
for (const r of runs.filter((r) => r.errCounts && Object.values(r.errCounts).some((v) => v))) out += `- **${r.name}**: ${Object.entries(r.errCounts).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join('; ')}\n`;
writeFileSync('results/tables.md', out);
console.log(out.length, 'bytes -> results/tables.md');
