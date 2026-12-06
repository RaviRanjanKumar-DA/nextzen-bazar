import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  base32Decode,
  base32Encode,
  newRecoveryCodes,
  otpauthUrl,
  totpAt,
  verifyTotp,
} from './totp';

// RFC 6238 Appendix B test secret "12345678901234567890" (SHA-1).
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));

test('base32 round trip', () => {
  const b = Buffer.from('hello nextzen');
  assert.deepEqual(base32Decode(base32Encode(b)), b);
  assert.equal(RFC_SECRET, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
});

test('matches RFC 6238 test vectors (last 6 digits)', () => {
  assert.equal(totpAt(RFC_SECRET, Math.floor(59 / 30)), '287082');
  assert.equal(totpAt(RFC_SECRET, Math.floor(1111111109 / 30)), '081804');
  assert.equal(totpAt(RFC_SECRET, Math.floor(1234567890 / 30)), '005924');
});

test('verify accepts ±1 step and rejects others', () => {
  const now = 1234567890 * 1000;
  const step = Math.floor(1234567890 / 30);
  assert.equal(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step), now), step);
  assert.equal(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step - 1), now), step - 1);
  assert.equal(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step + 3), now), null);
  assert.equal(verifyTotp(RFC_SECRET, 'abcdef', now), null);
});

test('otpauth url and recovery codes', () => {
  const u = otpauthUrl('ABC', '+919876543210', 'NextZen Bazar');
  assert.match(u, /^otpauth:\/\/totp\/NextZen%20Bazar%3A%2B919876543210\?secret=ABC&issuer=/);
  const codes = newRecoveryCodes();
  assert.equal(codes.length, 8);
  assert.equal(new Set(codes).size, 8);
  for (const c of codes) assert.match(c, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
});
