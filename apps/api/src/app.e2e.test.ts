import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';

process.env.NODE_ENV = 'test';

let app: INestApplication;
let base: string;

before(async () => {
  const { createApp } = await import('./app.factory');
  app = await createApp();
  await app.listen(0);
  base = await app.getUrl();
});

after(async () => {
  await app?.close();
});

test('GET /v1/health/live → 200 ok', async () => {
  const res = await fetch(`${base}/v1/health/live`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok' });
  assert.ok(res.headers.get('x-request-id'), 'request id header present');
});

test('GET /v1/health → database and redis ok (Docker services must be up)', async () => {
  const res = await fetch(`${base}/v1/health`);
  const body = (await res.json()) as { status: string; checks: Record<string, { ok: boolean }> };
  assert.equal(res.status, 200, JSON.stringify(body));
  assert.equal(body.status, 'ok');
  assert.equal(body.checks.database?.ok, true);
  assert.equal(body.checks.redis?.ok, true);
});

test('unknown route → standard error shape with requestId', async () => {
  const res = await fetch(`${base}/v1/nope`, { headers: { 'x-request-id': 'test-123' } });
  assert.equal(res.status, 404);
  const body = (await res.json()) as { error: Record<string, unknown> };
  assert.equal(body.error.status, 404);
  assert.equal(body.error.code, 'NOT_FOUND');
  assert.equal(body.error.requestId, 'test-123');
});

test('unversioned route is not served', async () => {
  const res = await fetch(`${base}/health/live`);
  assert.equal(res.status, 404);
});

test('OpenAPI docs list the health routes', async () => {
  const res = await fetch(`${base}/docs-json`);
  assert.equal(res.status, 200);
  const doc = (await res.json()) as { info: { title: string }; paths: Record<string, unknown> };
  assert.equal(doc.info.title, 'NextZen Bazar API');
  assert.ok(doc.paths['/v1/health'] && doc.paths['/v1/health/live']);
});

test('security headers set by helmet', async () => {
  const res = await fetch(`${base}/v1/health/live`);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-powered-by'), null);
});
