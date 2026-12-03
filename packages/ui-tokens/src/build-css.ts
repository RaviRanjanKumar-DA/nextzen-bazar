// Writes dist/tokens.css and dist/tailwind.css (run after tsc).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildCss, buildTailwindTheme } from './index.js';

const dist = (name: string) => fileURLToPath(new URL(`./${name}`, import.meta.url));
writeFileSync(dist('tokens.css'), buildCss());
writeFileSync(dist('tailwind.css'), buildTailwindTheme());
console.warn('ui-tokens: wrote dist/tokens.css and dist/tailwind.css');
