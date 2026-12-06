import type { SiteInfo } from '@nextzen/shared';

/** Public site info (contact + social links) for the footer; cached 5 min, safe fallback. */
export async function getSiteInfo(): Promise<SiteInfo | null> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/v1/site`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(3000),
    });
    return res.ok ? ((await res.json()) as SiteInfo) : null;
  } catch {
    return null;
  }
}
