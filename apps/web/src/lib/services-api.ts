import type { ServiceCategoryCard, ServiceCategoryView } from '@nextzen/shared';
import { webServerHeaders } from './web-server';

/** GET from the services API on the server. null = not found or unreachable. */
async function get<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/v1/services${path}`, {
      headers: webServerHeaders(),
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(5000),
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

const seg = encodeURIComponent;
export const getServiceCategories = (city: string) =>
  get<ServiceCategoryCard[]>(`/categories?city=${seg(city)}`);
export const getServiceCategory = (slug: string, city: string) =>
  get<ServiceCategoryView>(`/categories/${seg(slug)}?city=${seg(city)}`);
