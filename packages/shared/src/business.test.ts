import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDays,
  formatSupportHours,
  isOpenNow,
  legalSettingsSchema,
  supportHoursSchema,
} from './business.js';

test('support hours: days and times read naturally in English and Hindi', () => {
  const h = supportHoursSchema.parse({ days: [6, 1, 2, 3, 4, 5], open: '09:00', close: '19:30' });
  assert.deepEqual(h.days, [1, 2, 3, 4, 5, 6]);
  assert.equal(formatSupportHours(h, 'en'), 'Mon–Sat, 9:00 am – 7:30 pm');
  assert.equal(formatSupportHours(h, 'hi'), 'सोम–शनि, सुबह 9:00 – शाम 7:30');
  assert.equal(formatDays([0, 1, 2, 3, 4, 5, 6], 'en'), 'Every day');
  assert.equal(formatDays([1, 3, 5], 'en'), 'Mon, Wed, Fri');
  assert.equal(formatDays([0, 5, 6], 'en'), 'Fri–Sun');
  assert.equal(
    supportHoursSchema.safeParse({ days: [], open: '09:00', close: '18:00' }).success,
    false,
  );
  assert.equal(
    supportHoursSchema.safeParse({ days: [1], open: '9am', close: '18:00' }).success,
    false,
  );
});

test('isOpenNow checks IST, including shifts past midnight', () => {
  const h = supportHoursSchema.parse({ days: [1, 2, 3, 4, 5, 6], open: '09:00', close: '19:00' });
  // Mon 7 Dec 2026 10:00 IST = 04:30 UTC
  assert.equal(isOpenNow(h, new Date('2026-12-07T04:30:00Z')), true);
  // Mon 19:00 IST (closing time) = 13:30 UTC
  assert.equal(isOpenNow(h, new Date('2026-12-07T13:30:00Z')), false);
  // Sun 6 Dec 10:00 IST
  assert.equal(isOpenNow(h, new Date('2026-12-06T04:30:00Z')), false);
  const night = supportHoursSchema.parse({ days: [5], open: '22:00', close: '02:00' });
  // Sat 12 Dec 01:00 IST (tail of Friday's shift) = Fri 19:30 UTC
  assert.equal(isOpenNow(night, new Date('2026-12-11T19:30:00Z')), true);
});

test('legal settings: GSTIN checked, phone normalised, blanks allowed', () => {
  const ok = legalSettingsSchema.parse({
    gstin: '10abcde1234f1z5',
    grievance: { phone: '98765 43210' },
  });
  assert.equal(ok.gstin, '10ABCDE1234F1Z5');
  assert.equal(ok.grievance.phone, '+919876543210');
  assert.equal(legalSettingsSchema.safeParse({ gstin: '123' }).success, false);
  assert.equal(legalSettingsSchema.parse({}).legalName, '');
});
