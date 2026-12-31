/**
 * One spelling for searching: lower case, punctuation → space, Hindi nukta dropped and
 * chandrabindu → anusvara (बाज़ार = बाजार, दाँत = दांत).
 */
export const normalise = (s: string): string =>
  s
    .normalize('NFD')
    .toLowerCase()
    .replace(/\u093c/g, '')
    .replace(/\u0901/g, '\u0902')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .normalize('NFC')
    .trim();

/** Stored text starts with a space, so "% word%" matches the start of any word. */
export const searchText = (...parts: (string | null | undefined)[]): string =>
  ` ${normalise(parts.filter(Boolean).join(' '))} `;

// Words that carry no meaning in "dawa ki dukan near me in Bettiah".
const STOP = new Set(
  (
    'in at of the a an and for near nearby me my best top all ka ki ke ko me mein main se paas pas wala wale ' +
    'shop shops store dukan dukaan service services bettiah betiah motihari bihar champaran ' +
    'में की का के को से पास वाला वाली दुकान दुकानें बेतिया मोतिहारी बिहार चंपारण चम्पारण'
  )
    .split(' ')
    .map(normalise),
);

/** Search words, without filler; if everything is filler ("shop"), all words are kept. */
export function searchTokens(q: string): string[] {
  const all = [...new Set(normalise(q).split(' ').filter(Boolean))].slice(0, 8);
  const useful = all.filter((w) => !STOP.has(w));
  return useful.length ? useful : all;
}
