// Verifies every local service is up and correctly configured.
// Usage: pnpm services:check   (exit code 1 if anything fails)
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// Minimal .env reader (no dependency needed).
function loadEnv() {
  const file = existsSync(join(root, '.env')) ? '.env' : '.env.example';
  const out = {};
  for (const line of readFileSync(join(root, file), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^"(.*)"$/, '$1');
  }
  return out;
}
const env = { ...loadEnv(), ...process.env };

function psql(db, sql) {
  return execFileSync(
    'docker',
    ['compose', 'exec', '-T', 'postgres', 'psql', '-U', env.POSTGRES_USER, '-d', db, '-tAc', sql],
    { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  ).trim();
}

function redisPing() {
  return new Promise((resolve, reject) => {
    const sock = net.connect(6390, '127.0.0.1');
    let buf = '';
    sock.setTimeout(3000, () => reject(new Error('timeout')));
    sock.on('connect', () => sock.write(`AUTH ${env.REDIS_PASSWORD}\r\nPING\r\n`));
    sock.on('data', (d) => {
      buf += d.toString();
      if (buf.includes('PONG')) {
        sock.end();
        resolve(buf.includes('+OK') ? 'PONG (auth ok)' : 'PONG');
      } else if (buf.includes('-')) {
        sock.end();
        reject(new Error(buf.trim()));
      }
    });
    sock.on('error', reject);
  });
}

async function http(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

const checks = [
  [
    'Postgres (5450) + extensions',
    async () => {
      const ext = psql(
        env.POSTGRES_DB,
        "select string_agg(extname, ',' order by extname) from pg_extension where extname in ('vector','pg_trgm','citext','pgcrypto')",
      );
      if (ext !== 'citext,pg_trgm,pgcrypto,vector') throw new Error(`extensions: ${ext}`);
      const v = psql(env.POSTGRES_DB, "select '[1,2,3]'::vector <-> '[1,2,4]'::vector");
      return `extensions ok, vector distance test = ${v}`;
    },
  ],
  [
    'Postgres test DB',
    async () => {
      const r = psql('nextzen_test', "select count(*) from pg_extension where extname='vector'");
      if (r !== '1') throw new Error('nextzen_test missing vector extension');
      return 'nextzen_test ready';
    },
  ],
  ['Redis (6390)', redisPing],
  [
    'S3 storage (9050) + buckets',
    async () => {
      // S3 API answers (an unsigned request is refused with 403 — that proves it is up).
      const res = await fetch('http://localhost:9050/', { signal: AbortSignal.timeout(3000) });
      if (res.status >= 500) throw new Error(`S3 API HTTP ${res.status}`);
      const list = execFileSync(
        'docker',
        [
          'compose',
          'exec',
          '-T',
          's3',
          'sh',
          '-c',
          'echo s3.bucket.list | weed shell -master=s3:9333',
        ],
        { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      );
      for (const b of [env.S3_BUCKET_PUBLIC, env.S3_BUCKET_PRIVATE]) {
        if (!list.includes(b)) throw new Error(`bucket ${b} missing`);
      }
      return `API up, buckets ${env.S3_BUCKET_PUBLIC} + ${env.S3_BUCKET_PRIVATE} (browser http://localhost:9051)`;
    },
  ],
  [
    'Mailpit (8050 web / 1050 SMTP)',
    async () => {
      const info = await (await http('http://localhost:8050/api/v1/info')).json();
      return `${info.Version} — inbox http://localhost:8050`;
    },
  ],
];

let failed = 0;
for (const [name, fn] of checks) {
  try {
    console.log(`  ✔ ${name}: ${await fn()}`);
  } catch (e) {
    failed++;
    console.log(`  ✘ ${name}: ${e.message.split('\n')[0]}`);
  }
}
console.log(failed ? `\n${failed} check(s) failed.` : '\nAll services healthy.');
process.exit(failed ? 1 : 0);
