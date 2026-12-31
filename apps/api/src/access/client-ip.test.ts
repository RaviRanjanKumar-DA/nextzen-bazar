import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import { clientIpMiddleware, isWebServer } from './client-ip';

const secret = 's'.repeat(40);
function run(headers: Record<string, string>, own = secret) {
  const req = { ip: '10.0.0.1', headers: { ...headers } } as unknown as Request;
  clientIpMiddleware(own)(req, {} as Response, () => undefined);
  return { ip: req.ip, web: isWebServer(req), left: req.headers['x-web-secret'] };
}

test('the website’s server may name the visitor', () => {
  const ok = { 'x-web-secret': secret, 'x-visitor-ip': '49.36.1.2' };
  assert.deepEqual(run(ok), { ip: '49.36.1.2', web: false, left: undefined });
  assert.deepEqual(run({ 'x-web-secret': secret }), { ip: '10.0.0.1', web: true, left: undefined });
});

test('nobody else may', () => {
  const ip = { 'x-visitor-ip': '49.36.1.2' };
  const no = { ip: '10.0.0.1', web: false, left: undefined };
  assert.deepEqual(run(ip), no);
  assert.deepEqual(run({ ...ip, 'x-web-secret': 'wrong' }), no);
  assert.deepEqual(run({ ...ip, 'x-web-secret': '' }, ''), no, 'no secret set: the door is closed');
});
