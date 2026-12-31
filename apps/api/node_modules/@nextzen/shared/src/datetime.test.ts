import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDateIST, formatDateTimeIST, istDateKey } from './datetime.js';

// 18:45 UTC on 3 Dec = 00:15 IST on 4 Dec
const t = '2026-12-03T18:45:00Z';

test('IST day rolls over correctly', () => {
  assert.equal(istDateKey(t), '2026-12-04');
  assert.equal(istDateKey('2026-12-03T18:29:59Z'), '2026-12-03');
});

test('English and Hindi formats show the IST date and time', () => {
  assert.match(formatDateIST(t, 'en'), /4 Dec 2026/);
  assert.match(formatDateTimeIST(t, 'en'), /12:15/);
  const hi = formatDateTimeIST(t, 'hi');
  assert.match(hi, /2026/);
  assert.match(hi, /12:15/);
  assert.match(hi, /दिस/); // दिसंबर
});

test('istStartOfDay gives the UTC instant of IST midnight', async () => {
  const { istStartOfDay } = await import('./site.js');
  // 2026-12-06 01:00 IST = 2026-12-05 19:30 UTC → day starts 2026-12-05 18:30 UTC
  assert.equal(
    istStartOfDay(new Date('2026-12-05T19:30:00Z')).toISOString(),
    '2026-12-05T18:30:00.000Z',
  );
  // 2026-12-06 23:59 IST
  assert.equal(
    istStartOfDay(new Date('2026-12-06T18:29:00Z')).toISOString(),
    '2026-12-05T18:30:00.000Z',
  );
});
