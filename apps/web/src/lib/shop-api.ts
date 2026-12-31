import type { CategoryView, ProductList, ProductView, ShopView } from '@nextzen/shared';
import { webServerHeaders } from './web-server';

/** GET from the shop API on the server. null = not found or unreachable; pages show a clear message. */
async function get<T>(path: string, revalidate = 0): Promise<T | null> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/v1/shop${path}`, {
      headers: webServerHeaders(),
      ...(revalidate ? { next: { revalidate } } : { cache: 'no-store' }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export const getCategories = () => get<CategoryView[]>('/categories', 60);
export const getProduct = (slug: string) =>
  get<ProductView>(`/products/${encodeURIComponent(slug)}`);
export const getShop = (slug: string) => get<ShopView>(`/stores/${encodeURIComponent(slug)}`);
export const getProducts = (query: Record<string, string | undefined>) =>
  get<ProductList>(
    `/products?${new URLSearchParams(
      Object.entries(query).filter((e): e is [string, string] => !!e[1]),
    )}`,
  );
type Link = { slug: string; updatedAt: string };
export const getShopSitemap = () => get<{ products: Link[]; shops: Link[] }>('/sitemap', 3600);
