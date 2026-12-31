import type { DirectoryItem } from '@nextzen/shared';

/** Address line without repeating the area when the address already has it. */
export function addressLine(i: DirectoryItem, locale: 'hi' | 'en'): string {
  const known = i.address?.toLowerCase().includes((i.areaEn ?? '').toLowerCase());
  const pincode = i.pincode && !i.address?.includes(i.pincode) ? i.pincode : null;
  return [i.address, known ? null : locale === 'hi' ? i.areaHi : i.areaEn, pincode]
    .filter(Boolean)
    .join(', ');
}

/** Opens the phone's map app. */
export const directionsUrl = (i: DirectoryItem, city: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    i.lat !== null && i.lng !== null
      ? `${i.lat},${i.lng}`
      : [i.name, i.address, city, 'Bihar'].filter(Boolean).join(', '),
  )}`;
