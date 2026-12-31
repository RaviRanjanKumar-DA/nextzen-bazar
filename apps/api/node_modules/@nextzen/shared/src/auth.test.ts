import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  deviceName,
  normalizeIndianMobile,
  otpVerifySchema,
  profileUpdateSchema,
  twoFactorCodeSchema,
} from './auth.js';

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

test('deviceName labels common devices', () => {
  assert.equal(
    deviceName(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140 Safari/537.36',
    ),
    'Chrome on Windows',
  );
  assert.equal(
    deviceName('Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile Safari/537.36'),
    'Chrome on Android',
  );
  assert.equal(deviceName('Expo/1017 CFNetwork/1490 Darwin/23 iPhone'), 'NextZen app on iPhone');
  assert.equal(deviceName(null), 'an unknown device');
});

test('2-step code and profile schemas', () => {
  assert.equal(twoFactorCodeSchema.parse({ code: ' 123456 ' }).code, '123456');
  assert.equal(twoFactorCodeSchema.parse({ code: 'ab12-cd34' }).code, 'AB12-CD34');
  assert.equal(twoFactorCodeSchema.safeParse({ code: '12345' }).success, false);
  assert.equal(profileUpdateSchema.safeParse({}).success, false);
  assert.equal(profileUpdateSchema.parse({ email: ' A@B.in ' }).email, 'a@b.in');
  assert.equal(profileUpdateSchema.parse({ email: '' }).email, '');
});
