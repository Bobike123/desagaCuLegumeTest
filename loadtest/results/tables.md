### A. Step ladder, app as shipped (DB rate limiter failing -> in-memory fallback), 1 app instance, no CDN

| run | VUs | p50 ms | p95 ms | p99 ms | req/s | err % | app CPU % (1 core=100) | DB CPU % (2 cores=200) | PostgREST CPU % | pool waiting (peak) | loop lag p99 ms (peak, 10 ms floor) | host noise on DB cores % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| step-100 | 100 | 16 | 43 | 81 | 28 | 0.01 | 17 | 31 | 7 | 2 | 19 | 6 |
| step-150 | 150 | 22 | 51 | 88 | 42 | 0.00 | 24 | 47 | 10 | 4 | 23 | 12 |
| step-250 | 250 | 27 | 83 | 144 | 70 | 0.00 | 45 | 88 | 18 | 8 | 34 | 11 |
| step-350 | 350 | 40 | 173 | 285 | 97 | 0.00 | 65 | 123 | 25 | 19 | 119 | 10 |
| step-500 | 500 | 327 | 1012 | 1594 | 121 | 0.01 | 88 | 164 | 35 | 185 | 242 | 12 |
| step-750 | 750 | 1649 | 2938 | 4299 | 128 | 0.04 | 91 | 171 | 37 | 317 | 487 | 10 |
| step-1000 | 1000 | 2532 | 5949 | 30000 | 124 | 2.76 | 91 | 155 | 35 | 302 | 541 | 13 |

### B. Step ladder with the DB rate limiter repaired (experiment), 1 app instance, no CDN

| run | VUs | p50 ms | p95 ms | p99 ms | req/s | err % | app CPU % (1 core=100) | DB CPU % (2 cores=200) | PostgREST CPU % | pool waiting (peak) | loop lag p99 ms (peak, 10 ms floor) | host noise on DB cores % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rlfix-step-250 | 250 | 25 | 82 | 131 | 70 | 0.00 | 39 | 84 | 17 | 11 | 35 | 10 |
| rlfix-step-500 | 500 | 167 | 584 | 834 | 130 | 0.01 | 80 | 171 | 34 | 99 | 179 | 7 |
| rlfix-step-750 | 750 | 1170 | 2602 | 3515 | 142 | 0.01 | 89 | 188 | 44 | 302 | 308 | 6 |
| rlfix-step-1000 | 1000 | 2379 | 5839 | 8122 | 139 | 4.12 | 94 | 186 | 46 | 435 | 557 | 7 |

### B2. Same ladder with tiers on isolated PHYSICAL cores (validation; DB has 3 threads, so DB CPU max = 300)

| run | VUs | p50 ms | p95 ms | p99 ms | req/s | err % | app CPU % (1 core=100) | DB CPU % (2 cores=200) | PostgREST CPU % | pool waiting (peak) | loop lag p99 ms (peak, 10 ms floor) | host noise on DB cores % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| iso-step-250 | 250 | 25 | 77 | 131 | 70 | 0.00 | 36 | 93 | 18 | 11 | 40 | 22 |
| iso-step-500 | 500 | 58 | 282 | 454 | 136 | 0.00 | 68 | 208 | 39 | 41 | 212 | 17 |
| iso-step-750 | 750 | 717 | 1729 | 2372 | 162 | 0.01 | 82 | 265 | 58 | 223 | 264 | 15 |
| iso-step-1000 | 1000 | 1749 | 4480 | 6105 | 159 | 1.79 | 88 | 263 | 65 | 442 | 411 | 20 |

### C. Spike / soak / stress (as shipped)

| run | VUs | p50 ms | p95 ms | p99 ms | req/s | err % | app CPU % (1 core=100) | DB CPU % (2 cores=200) | PostgREST CPU % | pool waiting (peak) | loop lag p99 ms (peak, 10 ms floor) | host noise on DB cores % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| spike | 2000 | 543 | 18761 | 29970 | 72 | 12.67 | 36 | 59 | 14 | 300 | 525 | 15 |
| stress-1000 | 4000 | 888 | 27957 | 30001 | 152 | 34.89 | 76 | 96 | 23 | 322 | 764 | 17 |
| soak-500 | 500 | 395 | 997 | 1419 | 157 | 0.01 | 92 | 163 | 33 | 154 | 286 | 10 |

### D. Scaling and tuning experiments @ 1000 users

| run | VUs | p50 ms | p95 ms | p99 ms | req/s | err % | app CPU % (1 core=100) | DB CPU % (2 cores=200) | PostgREST CPU % | pool waiting (peak) | loop lag p99 ms (peak, 10 ms floor) | host noise on DB cores % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| base-1000 | 1000 | 3188 | 6717 | 20247 | 117 | 3.00 | 94 | 168 | 39 | 403 | 662 | 17 |
| scaling2-1000-INVALID(lb-header-buffer-bug) | 1000 | 1324 | 15691 | 30001 | 132 | 11.28 | 60 | 178 | 55 | 403 | 393 | 15 |
| exp-pool30-1000 | 1000 | 2815 | 6878 | 30000 | 118 | 4.72 | 96 | 171 | 40 | 417 | 705 | 16 |
| exp-ordersidx-1000 | 1000 | 2627 | 4886 | 19935 | 133 | 1.37 | 97 | 162 | 39 | 383 | 572 | 14 |
| scaling2-1000 | 1000 | 1151 | 4128 | 30000 | 145 | 3.94 | 56 | 188 | 56 | 327 | 119 | 8 |

### E. CDN-cache experiment (limiter repaired; nginx honouring the app's Cache-Control)

| run | VUs | p50 ms | p95 ms | p99 ms | req/s | err % | app CPU % (1 core=100) | DB CPU % (2 cores=200) | PostgREST CPU % | pool waiting (peak) | loop lag p99 ms (peak, 10 ms floor) | host noise on DB cores % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rlfix-cdn-step-1000 | 1000 | 20 | 2030 | 5025 | 251 | 1.48 | 87 | 111 | 27 | 51 | 215 | 11 |
| rlfix-cdn-step-1500 | 1500 | 44 | 18917 | 30001 | 238 | 5.32 | 91 | 111 | 27 | 56 | 437 | 14 |

### F. Dependency failure @ 500 users

| run | VUs | p50 ms | p95 ms | p99 ms | req/s | err % | app CPU % (1 core=100) | DB CPU % (2 cores=200) | PostgREST CPU % | pool waiting (peak) | loop lag p99 ms (peak, 10 ms floor) | host noise on DB cores % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| deps-500 | 500 | 314 | 12934 | 30001 | 93 | 3.11 | 60 | 108 | 24 | 997 | 562 | 18 |

### Per-endpoint-group p95 (ms) at selected steps

| group | step-100 | step-350 | step-500 | step-750 | step-1000 |
|---|---|---|---|---|---|
| order_get | 16 | 90 | 656 | 1800 | 2549 |
| checkout | 39 | 187 | 882 | 2354 | 3431 |
| admin_product_put | 34 | 169 | 1647 | 4612 | 6586 |
| product | 18 | 116 | 861 | 2401 | 3630 |
| config | 15 | 78 | 631 | 1825 | 2512 |
| cart_add | 25 | 125 | 866 | 2334 | 3263 |
| orders_list | 13 | 84 | 648 | 1741 | 2570 |
| admin_product_get | 20 | 109 | 1043 | 2747 | 3992 |
| cart_get | 15 | 83 | 652 | 1837 | 2573 |
| admin_orders | 62 | 220 | 751 | 1924 | 2728 |
| admin_stats | 20 | 130 | 625 | 1841 | 2686 |
| page | 9 | 40 | 308 | 1229 | 30000 |
| login | 100 | 371 | 2188 | 5836 | 30000 |
| session | 8 | 45 | 338 | 1103 | 22054 |
| cart_put | 38 | 194 | 946 | 2415 | 3249 |
| catalog | 39 | 190 | 1109 | 2915 | 4284 |
| horeca | 16 | 85 | 644 | 1872 | 2570 |

### Error types (whole run, counts)

- **cdn-sanity-300**: err_5xx=391
- **cdn-sanity2-300**: err_5xx=375
- **rlfix-step-500**: err_timeout_or_conn=5
- **rlfix-step-750**: err_timeout_or_conn=10
- **rlfix-step-1000**: err_timeout_or_conn=38; err_other_4xx=2371; err_5xx=121
- **scaling2-1000**: err_timeout_or_conn=1247; err_5xx=1540
- **rlfix-cdn-step-1000**: err_5xx=1690
- **rlfix-cdn-step-1500**: err_timeout_or_conn=3559; err_5xx=2462
- **iso-step-500**: err_timeout_or_conn=1
- **iso-step-750**: err_timeout_or_conn=10
- **iso-step-1000**: err_timeout_or_conn=15; err_403=3; err_other_4xx=1183; err_5xx=58
