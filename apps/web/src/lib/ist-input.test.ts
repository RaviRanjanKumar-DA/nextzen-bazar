import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromIstInput, toIstInput } from './ist-input.ts';

test('datetime-local fields are Indian time both ways', () => {
  assert.equal(fromIstInput('2027-01-26T00:00'), '2027-01-25T18:30:00.000Z');
  assert.equal(toIstInput('2027-01-25T18:30:00.000Z'), '2027-01-26T00:00');
  assert.equal(fromIstInput(''), null);
  assert.equal(toIstInput(null), '');
});
