import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inApp } from './paths.ts';

test('alerts for customers, shops and workers open in the app, staff pages on the website', () => {
  for (const p of [
    '/orders/1b2c',
    '/bookings/9',
    '/vendor/orders',
    '/vendor',
    '/provider/settings',
  ])
    assert.equal(inApp(p), true, p);
  for (const p of ['/admin/vendors', '/admin/providers?photo=1', '/', '/ordersx', '//evil.example'])
    assert.equal(inApp(p), false, p);
});
