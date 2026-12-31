import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  MAX_QTY,
  type CategoryView,
  type ProductCard,
  type ProductList,
  type ProductQuery,
  type ProductView,
  type ShopView,
} from '@nextzen/shared';
import { PrismaService } from '../prisma/prisma.service';

const cardInclude = {
  category: true,
  vendor: { select: { slug: true, shopName: true } },
  images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { fileId: true } },
  variants: { where: { isActive: true }, orderBy: [{ pricePaise: 'asc' }, { sortOrder: 'asc' }] },
} satisfies Prisma.ProductInclude;
type CardRow = Prisma.ProductGetPayload<{ include: typeof cardInclude }>;

const ORDER: Record<ProductQuery['sort'], Prisma.ProductOrderByWithRelationInput[]> = {
  popular: [{ soldCount: 'desc' }, { ratingAvg100: 'desc' }],
  newest: [],
  price_asc: [{ fromPricePaise: 'asc' }],
  price_desc: [{ fromPricePaise: 'desc' }],
  rating: [{ ratingAvg100: 'desc' }, { ratingCount: 'desc' }],
};

const categoryView = (c: CategoryView): CategoryView => ({
  id: c.id,
  slug: c.slug,
  nameEn: c.nameEn,
  nameHi: c.nameHi,
  icon: c.icon,
});

/** Escapes % _ \ so a search for "100%" means just that. */
const like = (w: string) => w.replace(/[\\%_]/g, '\\$&');

/** What customers can see: active products of approved shops, in cities where the shop is on. */
@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  /** Is the shop module on in this live city? (A city's own switch beats the default.) */
  async cityWithShop(slug: string) {
    const city = await this.prisma.city.findFirst({ where: { slug, isActive: true } });
    if (!city) return null;
    const flags = await this.prisma.featureFlag.findMany({
      where: { module: 'shop', OR: [{ cityId: city.id }, { cityId: null }] },
    });
    const flag = flags.find((f) => f.cityId === city.id) ?? flags.find((f) => !f.cityId);
    return flag?.enabled ? city : null;
  }

  async categories(): Promise<CategoryView[]> {
    const rows = await this.prisma.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
    });
    return rows.map(categoryView);
  }

  async products(q: ProductQuery): Promise<ProductList> {
    const { page, pageSize } = q;
    const empty = { items: [], total: 0, page, pageSize, fuzzy: false };
    const city = await this.cityWithShop(q.city);
    if (!city) return empty;
    const base: Prisma.ProductWhereInput = {
      status: 'active',
      vendor: { status: 'approved', cityId: city.id, ...(q.shop ? { slug: q.shop } : {}) },
      category: { isActive: true, ...(q.category ? { slug: q.category } : {}) },
      ...(q.minRupees !== undefined || q.maxRupees !== undefined
        ? {
            fromPricePaise: {
              ...(q.minRupees !== undefined ? { gte: q.minRupees * 100 } : {}),
              ...(q.maxRupees !== undefined ? { lte: q.maxRupees * 100 } : {}),
            },
          }
        : {}),
      ...(q.rating ? { ratingAvg100: { gte: q.rating * 100 } } : {}),
      variants: { some: { isActive: true, ...(q.inStock ? { stock: { gt: 0 } } : {}) } },
    };
    const words = (q.q ?? '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
    let where: Prisma.ProductWhereInput = {
      ...base,
      AND: words.map((w) => ({ searchText: { contains: like(w) } })),
    };
    let total = await this.prisma.product.count({ where });
    let fuzzy = false;
    if (!total && words.length) {
      // Nothing exact: try close spellings ("aata" → "atta").
      const text = words.join(' ');
      const near = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM products WHERE status = 'active' AND word_similarity(${text}, search_text) > 0.35
        ORDER BY word_similarity(${text}, search_text) DESC LIMIT 200`;
      where = { ...base, id: { in: near.map((n) => n.id) } };
      total = near.length ? await this.prisma.product.count({ where }) : 0;
      fuzzy = total > 0;
    }
    if (!total) return empty;
    const rows = await this.prisma.product.findMany({
      where,
      include: cardInclude,
      orderBy: [...ORDER[q.sort], { createdAt: 'desc' }, { id: 'asc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return { items: rows.map((r) => this.card(r)), total, page, pageSize, fuzzy };
  }

  async product(slug: string): Promise<ProductView> {
    const p = await this.prisma.product.findFirst({
      where: { slug, status: 'active', vendor: { status: 'approved' } },
      include: {
        ...cardInclude,
        vendor: { include: { city: true } },
        images: { orderBy: { sortOrder: 'asc' }, select: { fileId: true } },
        variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
        reviews: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: { user: { select: { name: true } } },
        },
      },
    });
    if (!p || !p.variants.length || !(await this.cityWithShop(p.vendor.city.slug)))
      throw new NotFoundException('This product is not available any more');
    const {
      variantId: _v,
      variantLabel: _l,
      ...card
    } = this.card({
      ...p,
      variants: [...p.variants].sort((a, b) => a.pricePaise - b.pricePaise),
    });
    return {
      ...card,
      description: p.description,
      category: categoryView(p.category),
      imageIds: p.images.map((i) => i.fileId),
      variants: p.variants.map((v) => ({
        id: v.id,
        label: v.label,
        pricePaise: v.pricePaise,
        mrpPaise: v.mrpPaise,
        available: Math.min(v.stock, MAX_QTY),
      })),
      shop: {
        slug: p.vendor.slug,
        shopName: p.vendor.shopName,
        city: p.vendor.city.slug,
        cityNameEn: p.vendor.city.nameEn,
        cityNameHi: p.vendor.city.nameHi,
        isOpen: p.vendor.isOpen,
      },
      reviews: p.reviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        author: r.user.name?.split(' ')[0] ?? '', // first name only
        createdAt: r.createdAt.toISOString(),
      })),
    };
  }

  async shop(slug: string): Promise<ShopView> {
    const v = await this.prisma.vendor.findFirst({
      where: { slug, status: 'approved' },
      include: { city: true, _count: { select: { products: { where: { status: 'active' } } } } },
    });
    if (!v || !(await this.cityWithShop(v.city.slug)))
      throw new NotFoundException('This shop is not available');
    return {
      slug: v.slug,
      shopName: v.shopName,
      description: v.description,
      city: v.city.slug,
      cityNameEn: v.city.nameEn,
      cityNameHi: v.city.nameHi,
      addressLine: v.addressLine,
      pincode: v.pincode,
      gstin: v.gstin,
      fssai: v.fssai,
      isOpen: v.isOpen,
      since: (v.approvedAt ?? v.createdAt).toISOString(),
      productCount: v._count.products,
    };
  }

  /** Newest product and shop addresses for /sitemap.xml. */
  async sitemap() {
    const [products, shops] = await Promise.all([
      this.prisma.product.findMany({
        where: {
          status: 'active',
          category: { isActive: true },
          vendor: { status: 'approved', city: { isActive: true } },
        },
        select: { slug: true, updatedAt: true },
        orderBy: { updatedAt: 'desc' },
        take: 20_000,
      }),
      this.prisma.vendor.findMany({
        where: { status: 'approved', city: { isActive: true } },
        select: { slug: true, updatedAt: true },
        take: 5_000,
      }),
    ]);
    return { products, shops };
  }

  private card(p: CardRow): ProductCard {
    const v = p.variants.find((x) => x.stock > 0) ?? p.variants[0]!;
    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      nameHi: p.nameHi,
      brand: p.brand,
      icon: p.category.icon,
      imageId: p.images[0]?.fileId ?? null,
      pricePaise: v.pricePaise,
      mrpPaise: v.mrpPaise,
      variantId: v.id,
      variantLabel: v.label,
      variantCount: p.variants.length,
      inStock: v.stock > 0,
      rating: p.ratingCount ? Math.round(p.ratingAvg100 / 10) / 10 : null,
      ratingCount: p.ratingCount,
      shopName: p.vendor.shopName,
      shopSlug: p.vendor.slug,
    };
  }
}
