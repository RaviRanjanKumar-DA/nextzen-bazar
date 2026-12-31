// Pure home-service helpers, used by browser code and by node:test.
export { duration, slotDay, slotTime } from '@nextzen/shared';

/** What someone picked on the price list, kept in the browser tab until the booking is made. */
export type Picks = Record<string, number>;
const key = (slug: string) => `nz_book_${slug}`;
export function readPicks(slug: string): Picks {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(key(slug)) ?? '{}');
    if (!raw || typeof raw !== 'object') return {};
    return Object.fromEntries(
      Object.entries(raw).filter(([, n]) => Number.isInteger(n) && (n as number) > 0),
    ) as Picks;
  } catch {
    return {};
  }
}
export function savePicks(slug: string, p: Picks | null): void {
  try {
    if (p) sessionStorage.setItem(key(slug), JSON.stringify(p));
    else sessionStorage.removeItem(key(slug));
  } catch {
    // private mode: the picks are lost on reload, nothing worse
  }
}
