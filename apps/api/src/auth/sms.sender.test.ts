import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { Msg91Sender } from './sms.sender';

// A stand-in for MSG91.
let reply = { status: 200, body: '{"type":"success","request_id":"1"}' };
let seen = { url: '', key: '' };
const server = createServer((req, res) => {
  seen = { url: `${req.method} ${req.url}`, key: String(req.headers.authkey) };
  res.writeHead(reply.status).end(reply.body);
});
let sms: Msg91Sender;
before(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  sms = new Msg91Sender('key1', 'tpl1', 300, `http://127.0.0.1:${port}/otp`);
});
after(() => server.close());

test('msg91: sends our own code to the number with country code', async () => {
  await sms.sendOtp('+919876543210', '012345');
  assert.equal(seen.url, 'POST /otp?template_id=tpl1&mobile=919876543210&otp=012345&otp_expiry=5');
  assert.equal(seen.key, 'key1');
});

test('msg91: an error is noticed also with status 200, and never shows the code', async () => {
  reply = { status: 200, body: '{"type":"error","message":"Invalid template"}' };
  await assert.rejects(sms.sendOtp('+919876543210', '012345'), (e: Error) => {
    return /Invalid template/.test(e.message) && !e.message.includes('012345');
  });
  reply = { status: 500, body: 'oops' };
  await assert.rejects(sms.sendOtp('+919876543210', '012345'), /MSG91 500/);
});
