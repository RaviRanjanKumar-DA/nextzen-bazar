import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTranslator } from '@nextzen/i18n';
import { duration, slotDay, slotTime } from './service-utils.ts';

test('slot times are shown in IST', () => {
  assert.equal(slotTime('2027-01-04T02:30:00.000Z'), '8–10 am');
  assert.equal(slotTime('2027-01-04T04:30:00.000Z'), '10 am–12 pm');
  assert.equal(slotTime('2027-01-04T06:30:00.000Z'), '12–2 pm');
  assert.equal(slotTime('2027-01-03T18:30:00.000Z'), '12–2 am');
  assert.equal(slotTime('2027-01-04T16:30:00.000Z'), '10 pm–12 am');
  assert.match(slotDay('2027-01-03T18:30:00.000Z', 'en'), /Mon.*4 Jan/);
});

test('duration', () => {
  const t = createTranslator('en');
  assert.deepEqual(
    [45, 60, 150].map((m) => duration(t, m)),
    ['45 min', '1 h', '2 h 30 min'],
  );
});
