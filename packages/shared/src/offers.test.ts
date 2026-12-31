import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  couponDiscount,
  couponInputSchema,
  ledgerEntrySchema,
  splitAmount,
  upiLink,
  upiSchema,
} from './offers.js';

test('couponDiscount: percent with a limit, flat, whole rupees, never the whole price', () => {
  const pct = { kind: 'percent' as const, value: 10, maxDiscountPaise: 5000 };
  assert.equal(couponDiscount(pct, 24990), 2400);
  assert.equal(couponDiscount(pct, 100_000), 5000);
  const flat = { kind: 'flat' as const, value: 5000, maxDiscountPaise: null };
  assert.equal(couponDiscount(flat, 20_000), 5000);
  assert.equal(couponDiscount(flat, 4000), 3900);
  assert.equal(couponDiscount(flat, 50), 0);
});

test('splitAmount adds up and never gives a shop more than its own subtotal', () => {
  assert.deepEqual(splitAmount(100, [1, 1, 1]), [33, 33, 34]);
  assert.deepEqual(splitAmount(0, [5, 5]), [0, 0]);
  assert.deepEqual(splitAmount(10, []), []);
  for (let i = 0; i < 300; i++) {
    const w = Array.from({ length: 1 + (i % 5) }, () => Math.ceil(Math.random() * 90_000));
    const sum = w.reduce((a, b) => a + b, 0);
    const amount = Math.floor(Math.random() * sum);
    const parts = splitAmount(amount, w);
    assert.equal(
      parts.reduce((a, b) => a + b, 0),
      amount,
    );
    assert.ok(parts.every((p, k) => p >= 0 && p <= w[k]!));
  }
});

test('coupon input: percent needs a limit and a sane value; the code is upper case', () => {
  const c = { code: 'new10', titleEn: 'Ten off', titleHi: 'दस कम', kind: 'percent', value: 10 };
  assert.equal(couponInputSchema.safeParse(c).success, false);
  assert.equal(couponInputSchema.parse({ ...c, maxDiscountPaise: 5000 }).code, 'NEW10');
  assert.equal(
    couponInputSchema.safeParse({ ...c, value: 95, maxDiscountPaise: 5000 }).success,
    false,
  );
});

test('ledger entry and UPI', () => {
  const requestId = '7f1f4d1c-5f3b-4e57-9b7a-0d6a3c1c2f10';
  const bad = ledgerEntrySchema.safeParse({ requestId, kind: 'adjustment', amountPaise: -500 });
  assert.equal(bad.success, false, 'an adjustment needs a note');
  assert.equal(upiSchema.parse(' Raj.Shop@OkSbi '), 'raj.shop@oksbi');
  assert.equal(upiSchema.safeParse('raj').success, false);
  assert.equal(
    upiLink('a@b', 'Next Zen', 12550, 'Shop 1'),
    'upi://pay?pa=a%40b&pn=Next%20Zen&am=125.50&cu=INR&tn=Shop%201',
  );
});
