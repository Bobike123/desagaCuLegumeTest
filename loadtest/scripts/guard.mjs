// Safety guard. Aborts unless every target points at loopback / the bench stack.
// The app has no DATABASE_URL: it talks to Postgres via supabase-js -> PostgREST, so the
// equivalent of "is this production?" is PUBLIC_SUPABASE_URL (+ the keys baked at build).
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const bad = [];
const isLocal = (u) => { try { const h = new URL(u).hostname; return ['127.0.0.1', 'localhost', '::1'].includes(h); } catch { return false; } };

const urls = [process.env.PUBLIC_SUPABASE_URL, process.env.BASE_URL].filter(Boolean);
const envFile = path.join(root, 'build', '.env');
if (!process.argv.includes('--infra-only') && existsSync(envFile)) {
  const m = readFileSync(envFile, 'utf8').match(/^PUBLIC_SUPABASE_URL=(.*)$/m);
  if (m) urls.push(m[1].replace(/["']/g, ''));
}
for (const u of urls) if (!isLocal(u)) bad.push(`non-loopback target: ${u.replace(/\/\/([^./]+)/, '//<host>')}`);
for (const [k, v] of Object.entries(process.env)) {
  if (/supabase\.co/i.test(v ?? '') || /pooler\.supabase/i.test(v ?? '')) bad.push(`env ${k} references supabase.co`);
}
if (bad.length) { console.error('GUARD ABORT:\n - ' + bad.join('\n - ')); process.exit(2); }
console.log('guard ok: all targets are loopback');
