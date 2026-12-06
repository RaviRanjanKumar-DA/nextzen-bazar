import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageHref, toBlocks } from './pages.ts';

test('toBlocks: headings, bullets, paragraphs; HTML stays text', () => {
  const b = toBlocks(
    'Intro line one\nline two\n\n## Rules\n- one\n- two\nAfter\n\n<script>x</script>',
  );
  assert.deepEqual(b, [
    { type: 'p', text: 'Intro line one line two' },
    { type: 'h', text: 'Rules' },
    { type: 'ul', items: ['one', 'two'] },
    { type: 'p', text: 'After' },
    { type: 'p', text: '<script>x</script>' },
  ]);
});

test('pageHref', () => {
  assert.equal(pageHref('about'), '/about');
  assert.equal(pageHref('refund'), '/legal/refund');
});
