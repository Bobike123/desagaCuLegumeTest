// usage: node report-summary.mjs <summary.json>  -> per-group table + error breakdown (measure phase)
import { readFileSync } from 'node:fs';
const d = JSON.parse(readFileSync(process.argv[2], 'utf8')), m = d.metrics;
const g = (k) => m[k]?.values;
const all = g('http_req_duration{phase:measure}'), fail = g('http_req_failed{phase:measure}'), n = g('http_reqs{phase:measure}');
console.log(`measure phase: ${n?.count} reqs, ${n?.rate?.toFixed(1)} req/s, p50 ${all?.med?.toFixed(0)} p95 ${all?.['p(95)']?.toFixed(0)} p99 ${all?.['p(99)']?.toFixed(0)} ms, error rate ${(fail?.rate * 100).toFixed(2)}%`);
console.log('journeys', g('journeys_completed')?.count, 'checkouts_ok', g('checkouts_ok')?.count ?? 0, 'vus_max', g('vus_max')?.max);
for (const k of Object.keys(m).filter((k) => k.startsWith('http_req_duration{phase:measure,grp:'))) {
  const grp = k.split('grp:')[1].replace('}', ''), v = m[k].values, f = m[k.replace('duration', 'failed')]?.values;
  console.log(grp.padEnd(18), `p50 ${v.med.toFixed(0).padStart(6)}  p95 ${v['p(95)'].toFixed(0).padStart(6)}  p99 ${v['p(99)'].toFixed(0).padStart(6)}  fail ${(f.rate * 100).toFixed(1)}%`);
}
for (const k of Object.keys(m).filter((k) => k.startsWith('errors_by_status{'))) console.log('ERR', k, m[k].values.count);
