import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { decryptSecret, encryptSecret } from './crypto';

test('encrypts with a fresh IV each time and decrypts back', () => {
  const key = randomBytes(32).toString('base64');
  const a = encryptSecret('sk-test-1234567890', key);
  const b = encryptSecret('sk-test-1234567890', key);
  assert.notEqual(a, b);
  assert.ok(!a.includes('sk-test'));
  assert.equal(decryptSecret(a, key), 'sk-test-1234567890');
});

test('wrong key or tampered value is rejected', () => {
  const key = randomBytes(32).toString('base64');
  const enc = encryptSecret('secret-value', key);
  assert.throws(() => decryptSecret(enc, randomBytes(32).toString('base64')));
  const parts = enc.split(':');
  parts[3] = Buffer.from('tampered').toString('base64');
  assert.throws(() => decryptSecret(parts.join(':'), key));
});
