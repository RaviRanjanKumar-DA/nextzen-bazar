import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  extraChargeSchema,
  jobEnd,
  providerDecisionSchema,
  SERVICE_CATEGORIES,
  slotStarts,
} from './services.js';

const rules = { openHour: 8, closeHour: 20, noticeHours: 2 };
const ist = (d: Date) => d.toLocaleString('sv', { timeZone: 'Asia/Kolkata' }).slice(0, 16);

test('slots are IST windows, with notice, for seven days', () => {
  const now = new Date('2027-01-05T10:15:00+05:30');
  const s = slotStarts(rules, 60, now).map(ist);
  assert.equal(s[0], '2027-01-05 14:00'); // 12:00 is less than two hours away
  assert.equal(s.at(-1), '2027-01-11 18:00');
  assert.equal(s.length, 3 + 6 * 6);
});

test('late evening moves on to the next IST day, even while UTC is still behind', () => {
  assert.equal(
    ist(slotStarts(rules, 60, new Date('2027-01-05T00:30:00+05:30'))[0]!),
    '2027-01-05 08:00',
  );
  assert.equal(
    ist(slotStarts(rules, 60, new Date('2027-01-05T21:00:00+05:30'))[0]!),
    '2027-01-06 08:00',
  );
});

test('long jobs start early enough to finish; the longest start first thing', () => {
  const now = new Date('2027-01-05T01:00:00+05:30');
  const day = (m: number) =>
    slotStarts(rules, m, now)
      .map(ist)
      .filter((s) => s.startsWith('2027-01-05'))
      .map((s) => s.slice(11, 13));
  assert.deepEqual(day(300), ['08', '10', '12', '14']);
  assert.deepEqual(day(600), ['08', '10']);
  const start = new Date('2027-01-05T08:00:00+05:30');
  assert.equal(jobEnd(start, 30).getTime() - start.getTime(), 2 * 3_600_000);
  assert.equal(jobEnd(start, 180).getTime() - start.getTime(), 3 * 3_600_000);
});

test('extra charge needs a note; approval needs the ID check', () => {
  assert.equal(extraChargeSchema.safeParse({ extraPaise: 5000 }).success, false);
  assert.equal(extraChargeSchema.safeParse({ extraPaise: 0 }).success, true);
  assert.equal(providerDecisionSchema.safeParse({ status: 'approved' }).success, false);
  assert.equal(
    providerDecisionSchema.safeParse({ status: 'approved', idChecked: true }).success,
    true,
  );
});

test('starting catalogue: unique addresses', () => {
  const slugs = SERVICE_CATEGORIES.flatMap((c) => [c.slug, ...c.services.map((s) => s[0])]);
  assert.equal(new Set(slugs).size, slugs.length);
});
