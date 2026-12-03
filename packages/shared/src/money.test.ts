import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatINR, paiseToRupees, rupeesToPaise } from './money.js';

test('rupeesToPaise rounds float input safely', () => {
  assert.equal(rupeesToPaise(19.99), 1999);
  assert.equal(rupeesToPaise(0.1 + 0.2), 30);
});

test('paiseToRupees converts back', () => {
  assert.equal(paiseToRupees(1999), 19.99);
  assert.throws(() => paiseToRupees(10.5));
});

test('formatINR uses Indian digit grouping', () => {
  assert.equal(formatINR(12345678), '₹1,23,456.78');
  assert.equal(formatINR(100000), '₹1,000');
});
