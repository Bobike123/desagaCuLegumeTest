// Generates infra/.env with throw-away secrets for the LOCAL bench stack only.
// Nothing here is, or can ever be, valid against a real Supabase project.
import { createHmac, randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'infra', '.env');
if (existsSync(out) && !process.argv.includes('--force')) {
  console.log('infra/.env already exists (use --force to regenerate)');
  process.exit(0);
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function jwt(role, secret) {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ role, iss: 'desaga-bench', iat: 1700000000, exp: 4102444800 });
  const sig = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}

const jwtSecret = randomBytes(24).toString('hex');
const lines = [
  `BENCH_PG_PASSWORD=${randomBytes(12).toString('hex')}`,
  `BENCH_JWT_SECRET=${jwtSecret}`,
  `BENCH_ANON_KEY=${jwt('anon', jwtSecret)}`,
  `BENCH_SERVICE_KEY=${jwt('service_role', jwtSecret)}`,
  `# --- tunables (experiments change these, then restore) ---`,
  `PGRST_DB_POOL=10`,
  `PG_MAX_CONNECTIONS=200`,
  '',
];
writeFileSync(out, lines.join('\n'), { mode: 0o600 });
console.log('wrote', out);
