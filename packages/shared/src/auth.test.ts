import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeIndianMobile, otpVerifySchema } from './auth.js';

test('normalizeIndianMobile accepts common formats', () => {
  for (const v of [
    '9876543210',
    '09876543210',
    '919876543210',
    '+91 98765-43210',
    '+919876543210',
  ]) {
    assert.equal(normalizeIndianMobile(v), '+919876543210', v);
  }
});

test('normalizeIndianMobile rejects invalid numbers', () => {
  for (const v of ['5876543210', '98765', '+1 5551234567', 'abcdefghij', '98765432100']) {
    assert.equal(normalizeIndianMobile(v), null, v);
  }
});

test('otpVerifySchema normalises phone and checks code', () => {
  assert.deepEqual(otpVerifySchema.parse({ phone: '9876543210', code: '123456' }), {
    phone: '+919876543210',
    code: '123456',
  });
  assert.equal(otpVerifySchema.safeParse({ phone: '9876543210', code: 'abc' }).success, false);
});
