// Preloaded via NODE_OPTIONS=--import (harness-level; app code untouched).
// Appends one JSON line/sec: event-loop delay (ms) p50/p99/max, rss, heap, cpu%.
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { appendFileSync } from 'node:fs';
const file = process.env.BENCH_MONITOR_FILE;
if (file) {
  const h = monitorEventLoopDelay({ resolution: 10 }); h.enable();
  let last = process.cpuUsage(), lastT = process.hrtime.bigint();
  setInterval(() => {
    const now = process.hrtime.bigint(), cpu = process.cpuUsage(last);
    const wall = Number(now - lastT) / 1e3; // us
    const m = process.memoryUsage();
    appendFileSync(file, JSON.stringify({
      t: Date.now(), pid: process.pid, cpu: +(((cpu.user + cpu.system) / wall) * 100).toFixed(1),
      lag_p50: +(h.percentile(50) / 1e6).toFixed(1), lag_p99: +(h.percentile(99) / 1e6).toFixed(1),
      lag_max: +(h.max / 1e6).toFixed(1), rss: m.rss, heap: m.heapUsed,
    }) + '\n');
    h.reset(); last = process.cpuUsage(); lastT = now;
  }, 1000).unref();
}
