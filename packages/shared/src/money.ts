/**
 * Money is always stored as integer paise (₹1 = 100 paise) to avoid
 * floating-point errors. Convert only for display.
 */
export type Paise = number;

export function rupeesToPaise(rupees: number): Paise {
  if (!Number.isFinite(rupees)) throw new Error('Invalid amount');
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: Paise): number {
  assertPaise(paise);
  return paise / 100;
}

/** Formats paise as Indian rupees, e.g. 12345678 → "₹1,23,456.78". */
export function formatINR(paise: Paise, opts: { decimals?: boolean } = {}): string {
  assertPaise(paise);
  const showDecimals = opts.decimals ?? paise % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(paise / 100);
}

function assertPaise(paise: Paise): void {
  if (!Number.isSafeInteger(paise)) throw new Error('Paise must be a safe integer');
}
