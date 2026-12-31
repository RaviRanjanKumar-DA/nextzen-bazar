// <input type="datetime-local"> has no time zone; staff always mean Indian time.
const IST_MS = 5.5 * 3_600_000;

export const toIstInput = (iso: string | null | undefined) =>
  iso ? new Date(new Date(iso).getTime() + IST_MS).toISOString().slice(0, 16) : '';

export const fromIstInput = (v: string) => (v ? new Date(`${v}:00+05:30`).toISOString() : null);
