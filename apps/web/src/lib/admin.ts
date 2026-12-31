import { ApiError } from '@nextzen/shared';

/** Any of these opens the admin area; each page checks its own permission. */
export const ADMIN_PERMISSIONS = [
  'users.read.all',
  'roles.manage',
  'settings.manage',
  'ai.manage',
  'audit.read',
  'orders.read.all',
  'kyc.approve',
  'catalog.manage.all',
  'payouts.manage',
];

/** Readable message from an API error, including field-level validation messages. */
export function apiMessage(e: unknown, fallback: string): string {
  if (!(e instanceof ApiError)) return fallback;
  const details = Array.isArray(e.details)
    ? (e.details as { field?: string; message?: string }[])
        .map((d) => (d.field ? `${d.field}: ${d.message}` : d.message))
        .join(' · ')
    : '';
  return details || e.message || fallback;
}
