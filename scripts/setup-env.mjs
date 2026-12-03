// Creates .env from .env.example on first run. Never overwrites an existing .env.
import { copyFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = join(root, '.env');
const example = join(root, '.env.example');

if (existsSync(env)) {
  console.log('.env already exists — left unchanged.');
} else {
  copyFileSync(example, env);
  console.log('Created .env from .env.example (all integrations in mock mode).');
}
