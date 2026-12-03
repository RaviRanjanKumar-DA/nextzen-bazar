import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCss, buildTailwindTheme, colors, type ThemeColors } from './index.js';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

// [foreground, background, minimum ratio] — 4.5 = WCAG AA normal text, 3 = UI components / large text
const pairs: [keyof ThemeColors, keyof ThemeColors, number][] = [
  ['text', 'bg', 4.5],
  ['text', 'surfaceAlt', 4.5],
  ['textMuted', 'bg', 4.5],
  ['textMuted', 'surfaceAlt', 4.5],
  ['onPrimary', 'primary', 4.5],
  ['onPrimary', 'primaryHover', 4.5],
  ['onAccent', 'accent', 4.5],
  ['primary', 'bg', 4.5], // primary used as link/text colour
  ['danger', 'bg', 4.5],
  ['success', 'bg', 4.5],
  ['warning', 'bg', 4.5],
  ['info', 'bg', 4.5],
  ['focus', 'bg', 3],
];

for (const theme of ['light', 'dark'] as const) {
  test(`${theme} theme meets WCAG AA contrast`, () => {
    const t = colors[theme];
    const fails = pairs
      .map(([fg, bg, min]) => ({ fg, bg, min, ratio: contrast(t[fg], t[bg]) }))
      .filter((x) => x.ratio < x.min)
      .map((x) => `${x.fg} on ${x.bg}: ${x.ratio.toFixed(2)} < ${x.min}`);
    assert.deepEqual(fails, []);
  });
}

test('light and dark define the same colour roles, all valid hex', () => {
  assert.deepEqual(Object.keys(colors.dark).sort(), Object.keys(colors.light).sort());
  for (const v of [...Object.values(colors.light), ...Object.values(colors.dark)])
    assert.match(v, /^#[0-9A-F]{6}$/i);
});

test('generated CSS has light, OS-dark and forced-dark blocks; Tailwind maps every colour', () => {
  const css = buildCss();
  assert.match(css, /--nz-primary: #A3123F;/);
  assert.match(css, /prefers-color-scheme: dark/);
  assert.match(css, /:root\[data-theme='dark'\]/);
  assert.match(css, /--nz-space-4: 1rem;/);
  const tw = buildTailwindTheme();
  for (const k of ['primary', 'on-primary', 'text-muted', 'surface-alt'])
    assert.match(tw, new RegExp(`--color-${k}: var\\(--nz-${k}\\)`));
});
