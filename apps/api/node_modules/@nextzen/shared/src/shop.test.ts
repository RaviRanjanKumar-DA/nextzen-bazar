import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  cartSchema,
  discountPercent,
  productInputSchema,
  slugify,
  vendorProfileSchema,
} from './shop.js';

const ID = '7b0f7d5e-6f0c-4f0f-9b57-0d8c1c3f7a11';

test('discountPercent rounds down and is never negative', () => {
  assert.equal(discountPercent(10000, 6601), 33);
  assert.equal(discountPercent(100, 100), 0);
  assert.equal(discountPercent(100, 200), 0);
});

test('slugify keeps Latin letters and digits only', () => {
  assert.equal(slugify('Aashirvaad Atta, 5 kg!'), 'aashirvaad-atta-5-kg');
  assert.equal(slugify('आटा'), '');
  assert.equal(slugify('ab cd', 3), 'ab');
});

test('products: price above MRP and repeated pack names are refused', () => {
  const v = { label: '1 kg', mrpPaise: 5000, pricePaise: 4500, stock: 3 };
  const p = { name: 'Atta', categoryId: ID, status: 'active' as const, variants: [v] };
  assert.equal(productInputSchema.safeParse(p).success, true);
  const dear = { ...p, variants: [{ ...v, pricePaise: 5100 }] };
  assert.equal(productInputSchema.safeParse(dear).success, false);
  const twice = { ...p, variants: [v, { ...v, label: '1 KG' }] };
  assert.equal(productInputSchema.safeParse(twice).success, false);
});

test('cart refuses duplicates; vendor form normalises phone and blanks', () => {
  const line = { variantId: ID, qty: 1 };
  assert.equal(cartSchema.safeParse({ items: [line, line] }).success, false);
  const v = vendorProfileSchema.parse({
    shopName: 'Raj Kirana',
    ownerName: 'Raj',
    phone: '98765 43210',
    city: 'bettiah',
    addressLine: 'Lal Bazar, Bettiah',
    pincode: '845438',
    gstin: '',
  });
  assert.equal(v.phone, '+919876543210');
  assert.equal(v.gstin, undefined);
});
