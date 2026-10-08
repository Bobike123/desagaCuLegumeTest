// DeSaga cu Legume - realistic mixed-persona load test.
//
// Persona by VU number (deterministic): 60% browser, 20% shopper, 10% buyer, 5% B2B, 5% admin.
// Each VU = one unique user; every journey logs in fresh (new session), then acts with 1-5 s think time.
//
// Env:
//   BASE_URL   target (default http://127.0.0.1:3001)       PROFILE  step | spike | soak | stress
//   TARGET     peak VUs                                      WARMUP_S ramp seconds (excluded from stats)
//   HOLD_S     measured hold seconds                         OUT      summary JSON path
//   SPIKE_FROM / SPIKE_TO  for PROFILE=spike                 HOT=1    buyers all target 20 hot products
import http from 'k6/http';
import exec from 'k6/execution';
import { sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const BASE = __ENV.BASE_URL || 'http://127.0.0.1:3001';
const ORIGIN = __ENV.ORIGIN_HEADER || 'http://127.0.0.1:3001'; // app is started with ORIGIN=this; also valid behind the LB
const PASSWORD = __ENV.BENCH_PASSWORD || 'Bench#Pass1';
const PROFILE = __ENV.PROFILE || 'step';
const TARGET = Number(__ENV.TARGET || 100);
const WARMUP_S = Number(__ENV.WARMUP_S || 60);
const HOLD_S = Number(__ENV.HOLD_S || 300);
const HOT = __ENV.HOT === '1';
const GROUPS = ['page', 'session', 'catalog', 'product', 'login', 'cart_add', 'cart_get', 'cart_put', 'orders_list',
  'checkout', 'order_get', 'config', 'horeca', 'admin_stats', 'admin_orders', 'admin_product_get', 'admin_product_put'];

export const errorsByStatus = new Counter('errors_by_status');
export const journeyTime = new Trend('journey_ms', true);
const journeys = new Counter('journeys_completed');
const checkoutsOk = new Counter('checkouts_ok');
// plain counters: tagged sub-metrics are not exported without thresholds
const errTimeout = new Counter('err_timeout_or_conn');   // status 0
const err429 = new Counter('err_429');
const err403 = new Counter('err_403');
const err4xx = new Counter('err_other_4xx');
const err5xx = new Counter('err_5xx');

function stages() {
  const to = (d, t) => ({ duration: `${d}s`, target: t });
  switch (PROFILE) {
    case 'spike': {
      const from = Number(__ENV.SPIKE_FROM || 100), peak = Number(__ENV.SPIKE_TO || 2000);
      return [to(60, from), to(120, from), to(10, peak), to(120, peak), to(10, from), to(300, from)];
    }
    case 'stress': // keep ramping past the breaking point
      return [to(WARMUP_S, TARGET), ...[1.5, 2, 3, 4].map((m) => to(120, Math.round(TARGET * m))), to(120, Math.round(TARGET * 4)), to(60, 50), to(120, 50)];
    default:
      return [to(WARMUP_S, TARGET), to(HOLD_S, TARGET), to(15, 0)];
  }
}

export const options = {
  discardResponseBodies: true,
  noConnectionReuse: false,
  userAgent: 'desaga-k6/1.0',
  scenarios: { mix: { executor: 'ramping-vus', startVUs: 0, stages: stages(), gracefulRampDown: '20s', gracefulStop: '30s' } },
  thresholds: Object.fromEntries(GROUPS.flatMap((g) => [
    [`http_req_duration{phase:measure,grp:${g}}`, ['max>=0']],
    [`http_req_failed{phase:measure,grp:${g}}`, ['rate>=0']],
  ]).concat([
    ['http_req_duration{phase:measure}', ['max>=0']], ['http_req_failed{phase:measure}', ['rate>=0']],
    ['http_reqs{phase:measure}', ['count>=0']],
  ])),
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

export function setup() { return { t0: Date.now() }; }

// ---- helpers -------------------------------------------------------------------------------
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (arr) => arr[rnd(0, arr.length - 1)];
const think = () => sleep(1 + Math.random() * 4);
function uuid() {
  const h = (n) => Array.from({ length: n }, () => rnd(0, 15).toString(16)).join('');
  return `${h(8)}-${h(4)}-4${h(3)}-${pick(['8', '9', 'a', 'b'])}${h(3)}-${h(12)}`;
}
// New IP per journey (= a new visitor); the app rate-limits per IP (api-read 300 / 15 min).
function ip() { const n = exec.vu.idInTest * 64 + (exec.vu.iterationInScenario % 64); return `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`; }
function productId() { // active, in-stock ids only (seed marks n%50 DRAFT, n%33 OUT_OF_STOCK)
  for (;;) { const n = rnd(1, 20000); if (n % 50 !== 0 && n % 33 !== 0) return n; }
}
let T0 = 0;
function phase() {
  const el = (Date.now() - T0) / 1000;
  return PROFILE === 'step' ? (el < WARMUP_S ? 'warmup' : el < WARMUP_S + HOLD_S ? 'measure' : 'rampdown') : 'measure';
}

class Client {
  constructor() { this.cookie = ''; this.ip = ip(); }
  hdr(extra = {}) {
    return { 'x-real-ip': this.ip, Origin: ORIGIN, ...(this.cookie ? { Cookie: this.cookie } : {}), ...extra };
  }
  req(method, path, grp, body, opts = {}) {
    const headers = this.hdr(body ? { 'Content-Type': 'application/json' } : {});
    const params = { headers, tags: { grp, phase: phase(), name: `${method} ${grp}` }, responseType: opts.text ? 'text' : 'none', timeout: '30s' };
    const res = http.request(method, BASE + path, body ? JSON.stringify(body) : null, params);
    if (res.status >= 400 || res.status === 0) {
      if (res.status === 0) errTimeout.add(1); else if (res.status === 429) err429.add(1); else if (res.status === 403) err403.add(1); else if (res.status >= 500) err5xx.add(1); else err4xx.add(1);
      errorsByStatus.add(1, { status: String(res.status), grp, phase: params.tags.phase, err: res.error_code ? String(res.error_code) : '' });
    }
    return res;
  }
  login(email, requireAdmin = false) {
    const res = this.req('POST', '/api/auth/login', 'login', { identity: email, password: PASSWORD, requireAdmin }, { text: true });
    const c = res.cookies && res.cookies.desaga_session;
    if (res.status === 200 && c && c.length) { this.cookie = `desaga_session=${c[c.length - 1].value}`; return true; }
    return false;
  }
}

// ---- browse building blocks ------------------------------------------------------------------
function view(c, kind, first) {
  const cat = pick(['legume', 'fructe', 'la-borcan']);
  if (kind === 'home') {
    if (first) { c.req('GET', '/', 'page'); c.req('GET', '/api/auth/session', 'session'); }
    c.req('GET', '/api/products?limit=100', 'catalog');
  } else if (kind === 'category') {
    if (first) { c.req('GET', `/produse/${cat}`, 'page'); c.req('GET', '/api/auth/session', 'session'); }
    c.req('GET', `/api/products?category=${cat}&limit=100`, 'catalog');
  } else if (kind === 'product') {
    const id = productId();
    if (first) { c.req('GET', `/produse/${id}`, 'page'); c.req('GET', '/api/auth/session', 'session'); }
    c.req('GET', `/api/products/${id}`, 'product');
  } else { // search: client-side filter over the loaded list
    if (first) { c.req('GET', '/produse', 'page'); c.req('GET', '/api/auth/session', 'session'); }
    c.req('GET', '/api/products?limit=100', 'catalog');
  }
}
const KINDS = ['home', 'home', 'home', 'category', 'category', 'category', 'product', 'product', 'product', 'search'];
function browse(c, n, first = true) { for (let i = 0; i < n; i++) { view(c, pick(KINDS), first && i === 0); think(); } }

// ---- personas ----------------------------------------------------------------------------------
function browserJourney(c) { browse(c, rnd(4, 8)); }

function shopperJourney(c, email) {
  if (!c.login(email)) return;
  c.req('GET', '/api/auth/session', 'session'); think();
  const added = [];
  for (let i = 0; i < rnd(5, 8); i++) {
    view(c, pick(KINDS), false); think();
    const pid = productId(); added.push(pid);
    c.req('POST', '/api/cart', 'cart_add', { productId: pid, quantity: rnd(1, 3) }); think();
    if (i % 3 === 2) { c.req('GET', '/api/cart', 'cart_get'); think(); }
  }
  c.req('PUT', '/api/cart', 'cart_put', { items: added.slice(0, 4).map((p) => ({ productId: p, quantity: rnd(1, 5) })) }); think();
  c.req('GET', '/api/cart', 'cart_get'); think();
}

function buyerJourney(c, email) {
  if (!c.login(email)) return;
  c.req('GET', '/api/auth/session', 'session'); think();
  browse(c, 2, false);
  const ids = [];
  for (let i = 0; i < 3; i++) {
    const pid = HOT ? rnd(1, 20) * 7 + 1 : productId(); ids.push(pid);
    c.req('POST', '/api/cart', 'cart_add', { productId: pid, quantity: rnd(1, 3) }); think();
  }
  c.req('GET', '/cos', 'page'); c.req('GET', '/api/cart', 'cart_get'); c.req('GET', '/api/config', 'config');
  c.req('GET', '/api/orders?limit=100', 'orders_list'); think();
  const r = c.req('POST', '/api/checkout', 'checkout', {
    items: ids.map((p) => ({ productId: p, quantity: 1 })), fullName: 'Bench Buyer', phone: '0700000000',
    deliveryMethod: 'PICKUP', paymentMethod: 'CASH_ON_DELIVERY', idempotencyKey: uuid(),
  }, { text: true });
  if (r.status === 201) {
    checkoutsOk.add(1);
    let id; try { id = JSON.parse(r.body).order.id; } catch (_) { /* ignore */ }
    think();
    if (id) c.req('GET', `/api/orders/${id}`, 'order_get');
  }
}

// "B2B": the app has no B2B pricing tier. Closest real flows: HORECA lead form + large (bulk) order.
function b2bJourney(c, email) {
  if (!c.login(email)) return;
  c.req('GET', '/horeca', 'page'); c.req('GET', '/api/auth/session', 'session'); think();
  browse(c, 2, false);
  c.req('POST', '/api/horeca', 'horeca', { businessName: `Restaurant ${exec.vu.idInTest}`, contactName: 'Chef', phone: '0700000000', productsNeeded: 'cartofi 200kg, ceapa 100kg' }); think();
  const items = Array.from({ length: 40 }, () => ({ productId: productId(), quantity: rnd(10, 50) }));
  const r = c.req('POST', '/api/checkout', 'checkout', {
    items, fullName: 'Bench Restaurant', phone: '0700000000', deliveryMethod: 'PICKUP', paymentMethod: 'CASH_ON_DELIVERY', idempotencyKey: uuid(),
  }, { text: true });
  if (r.status === 201) {
    checkoutsOk.add(1);
    let id; try { id = JSON.parse(r.body).order.id; } catch (_) { /* ignore */ }
    think();
    if (id) c.req('GET', `/api/orders/${id}`, 'order_get');
  }
}

function adminJourney(c) {
  const email = `admin${(exec.vu.idInTest % 20) + 1}@bench.test`;
  if (!c.login(email, true)) return;
  c.req('GET', '/admin/dashboard', 'page'); c.req('GET', '/api/admin/stats', 'admin_stats'); think();
  for (let p = 1; p <= 3; p++) { c.req('GET', `/api/orders?limit=50&page=${p}`, 'admin_orders'); think(); }
  c.req('GET', `/api/orders?limit=50&status=${pick(['PLACED', 'PROCESSING', 'SHIPPED'])}`, 'admin_orders'); think();
  for (let i = 0; i < 2; i++) {
    const id = productId();
    c.req('GET', `/api/products/${id}`, 'admin_product_get'); think();
    c.req('PUT', `/api/products/${id}`, 'admin_product_put', {
      name: `Produs ${id}`, description: 'Editat din benchmark', price: (1 + (id % 60)).toFixed(2), stock_quantity: 100000,
      category: pick(['legume', 'fructe', 'la-borcan']), status: 'ACTIVE', measure_unit: 'PER_KG', promotion_label: 'NONE',
    }); think();
  }
}

export default function (data) {
  T0 = data.t0;
  const v = exec.vu.idInTest, mod = v % 100;
  const c = new Client();
  const email = `user${((v - 1) % 50000) + 1}@bench.test`;
  const start = Date.now();
  if (mod < 60) browserJourney(c);
  else if (mod < 80) shopperJourney(c, email);
  else if (mod < 90) buyerJourney(c, email);
  else if (mod < 95) b2bJourney(c, email);
  else adminJourney(c);
  journeyTime.add(Date.now() - start);
  journeys.add(1);
  sleep(1 + Math.random() * 2);
}

export function handleSummary(data) {
  const out = __ENV.OUT || 'results/raw/last-summary.json';
  return { [out]: JSON.stringify(data) };
}
