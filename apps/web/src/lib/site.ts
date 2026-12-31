import type { PublicPage, SiteInfo } from '@nextzen/shared';
import { webServerHeaders } from './web-server';

/** Public site info (contact, maintenance, live cities); cached 1 min, safe fallback. */
export async function getSiteInfo(): Promise<SiteInfo | null> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/v1/site`, {
      headers: webServerHeaders(),
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(3000),
    });
    return res.ok ? ((await res.json()) as SiteInfo) : null;
  } catch {
    return null;
  }
}

/** A policy/about page (Hindi + English), cached 5 min. */
export async function getPage(slug: string): Promise<PublicPage | null> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/v1/pages/${slug}`, {
      headers: webServerHeaders(),
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(3000),
    });
    return res.ok ? ((await res.json()) as PublicPage) : null;
  } catch {
    return null;
  }
}
