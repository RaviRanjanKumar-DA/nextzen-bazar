/** What someone picked on a price list, kept until the booking is made or the app is closed. */
export type Picks = Record<string, number>;
const all = new Map<string, Picks>();
export const readPicks = (slug: string): Picks => all.get(slug) ?? {};
export const savePicks = (slug: string, p: Picks) => void all.set(slug, p);
