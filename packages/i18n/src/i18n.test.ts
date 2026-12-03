import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTranslator, en, hi, interpolate, pickLocale } from './index.js';

function keys(o: object, p = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'string' ? [`${p}${k}`] : keys(v as object, `${p}${k}.`),
  );
}

test('Hindi and English have exactly the same keys', () => {
  assert.deepEqual(keys(hi).sort(), keys(en).sort());
});

test('no empty strings and placeholders match between languages', () => {
  const ph = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
  const flat = (o: object, p = ''): [string, string][] =>
    Object.entries(o).flatMap(([k, v]) =>
      typeof v === 'string'
        ? [[`${p}${k}`, v] as [string, string]]
        : flat(v as object, `${p}${k}.`),
    );
  const hiMap = new Map(flat(hi));
  for (const [k, v] of flat(en)) {
    const h = hiMap.get(k)!;
    assert.ok(v.trim() && h.trim(), `empty string at ${k}`);
    assert.deepEqual(ph(h), ph(v), `placeholders differ at ${k}`);
  }
});

test('translator returns Hindi with interpolation', () => {
  const t = createTranslator('hi');
  assert.equal(t('auth.codeSentTo', { phone: '98765 43210' }), 'हमने 98765 43210 पर कोड भेजा है');
  assert.equal(createTranslator('en')('nav.orders'), 'My orders');
});

test('unknown key falls back to the key; unknown placeholder stays visible', () => {
  const t = createTranslator('en');
  // @ts-expect-error — not a real key
  assert.equal(t('nope.missing'), 'nope.missing');
  assert.equal(interpolate('Hi {{name}} {{x}}', { name: 'Ravi' }), 'Hi Ravi {{x}}');
});

test('pickLocale reads Accept-Language, defaults to Hindi', () => {
  assert.equal(pickLocale('en-IN,en;q=0.9'), 'en');
  assert.equal(pickLocale('hi-IN,hi;q=0.9,en;q=0.8'), 'hi');
  assert.equal(pickLocale(['fr-FR', 'en-GB']), 'en');
  assert.equal(pickLocale('fr'), 'hi');
  assert.equal(pickLocale(undefined), 'hi');
});
