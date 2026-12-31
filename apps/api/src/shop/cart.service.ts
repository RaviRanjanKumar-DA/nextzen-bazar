import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  MAX_CART_LINES,
  MAX_ONLINE_PAISE,
  MAX_QTY,
  splitAmount,
  type CartLine,
  type CartProblem,
  type CartQuote,
  type QuoteLine,
} from '@nextzen/shared';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogService } from './catalog.service';
import { RefundsService } from '../payments/refunds.service';
import { CouponsService, type CouponAsk } from './coupons.service';
import { ShopSettingsService } from './shop-settings.service';

/** The quote plus the ids checkout needs (never sent to the browser). */
export interface InternalQuote {
  quote: CartQuote;
  vendorIds: Map<string, string>; // shop slug → vendor id
  ownerIds: Set<string>; // users who own these shops
  couponId: string | null;
}

@Injectable()
export class CartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly settings: ShopSettingsService,
    private readonly coupons: CouponsService,
    private readonly refunds: RefundsService,
  ) {}

  async get(userId: string): Promise<{ items: CartLine[] }> {
    const items = await this.prisma.cartItem.findMany({
      where: { userId },
      orderBy: { updatedAt: 'asc' },
      select: { variantId: true, qty: true },
    });
    return { items };
  }

  /** Replaces the cart; variants that no longer exist are dropped quietly. */
  async replace(userId: string, items: CartLine[]): Promise<{ items: CartLine[] }> {
    const known = await this.prisma.productVariant.findMany({
      where: { id: { in: items.map((i) => i.variantId) } },
      select: { id: true },
    });
    const ids = new Set(known.map((v) => v.id));
    const keep = items.filter((i) => ids.has(i.variantId));
    await this.prisma.$transaction(async (tx) => {
      await tx.cartItem.deleteMany({
        where: { userId, variantId: { notIn: keep.map((i) => i.variantId) } },
      });
      for (const { variantId, qty } of keep)
        await tx.cartItem.upsert({
          where: { userId_variantId: { userId, variantId } },
          update: { qty },
          create: { userId, variantId, qty },
        });
    });
    return this.get(userId);
  }

  /** On login: the browser's guest cart joins the saved one; the larger quantity wins. */
  async merge(userId: string, guest: CartLine[]): Promise<{ items: CartLine[] }> {
    const lines = new Map((await this.get(userId)).items.map((i) => [i.variantId, i.qty]));
    for (const g of guest)
      lines.set(g.variantId, Math.min(MAX_QTY, Math.max(g.qty, lines.get(g.variantId) ?? 0)));
    const items = [...lines].map(([variantId, qty]) => ({ variantId, qty }));
    return this.replace(userId, items.slice(-MAX_CART_LINES));
  }

  async quote(items: CartLine[], citySlug: string, coupon?: CouponAsk): Promise<CartQuote> {
    return (await this.price(items, citySlug, this.prisma, coupon)).quote;
  }

  /** The one place cart prices are worked out: used by the cart page and again at checkout. */
  async price(
    items: CartLine[],
    citySlug: string,
    db: Prisma.TransactionClient = this.prisma,
    ask?: CouponAsk,
  ): Promise<InternalQuote> {
    const [settings, city, rows] = await Promise.all([
      this.settings.get(),
      this.catalog.cityWithShop(citySlug),
      db.productVariant.findMany({
        where: { id: { in: items.map((i) => i.variantId) } },
        include: {
          product: {
            include: {
              vendor: true,
              category: { select: { icon: true, isActive: true } },
              images: { orderBy: { sortOrder: 'asc' }, take: 1 },
            },
          },
        },
      }),
    ]);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const vendorIds = new Map<string, string>();
    const shops = new Map<string, CartQuote['shops'][number]>();
    let mrpPaise = 0;
    for (const { variantId, qty } of items) {
      const v = byId.get(variantId);
      if (!v) continue;
      const { product: p } = v;
      const available = Math.min(v.stock, MAX_QTY);
      let problem: CartProblem | null = null;
      if (
        !v.isActive ||
        p.status !== 'active' ||
        !p.category.isActive ||
        p.vendor.status !== 'approved'
      )
        problem = 'unavailable';
      else if (!city || p.vendor.cityId !== city.id) problem = 'other_city';
      else if (!p.vendor.isOpen) problem = 'shop_closed';
      else if (!available) problem = 'out_of_stock';
      else if (qty > available) problem = 'low_stock';
      const line: QuoteLine = {
        variantId,
        qty,
        available,
        name: p.name,
        nameHi: p.nameHi,
        variantLabel: v.label,
        productSlug: p.slug,
        imageId: p.images[0]?.fileId ?? null,
        icon: p.category.icon,
        pricePaise: v.pricePaise,
        mrpPaise: v.mrpPaise,
        problem,
      };
      const shop = shops.get(p.vendor.slug) ?? {
        shopSlug: p.vendor.slug,
        shopName: p.vendor.shopName,
        lines: [],
        subtotalPaise: 0,
        deliveryPaise: 0,
        discountPaise: 0,
        toFreeDeliveryPaise: 0,
      };
      shop.lines.push(line);
      if (!problem) {
        shop.subtotalPaise += v.pricePaise * qty;
        mrpPaise += v.mrpPaise * qty;
      }
      shops.set(p.vendor.slug, shop);
      vendorIds.set(p.vendor.slug, p.vendorId);
    }
    const list = [...shops.values()];
    const { deliveryPaise: fee, freeDeliveryAbovePaise: freeAbove } = settings;
    for (const s of list) {
      if (!s.subtotalPaise || !fee || (freeAbove && s.subtotalPaise >= freeAbove)) continue;
      s.deliveryPaise = fee;
      s.toFreeDeliveryPaise = freeAbove ? freeAbove - s.subtotalPaise : 0;
    }
    const sum = (f: (s: (typeof list)[number]) => number) => list.reduce((n, s) => n + f(s), 0);
    const subtotalPaise = sum((s) => s.subtotalPaise);
    const deliveryPaise = sum((s) => s.deliveryPaise);
    const coupon = ask ? await this.coupons.apply(ask, subtotalPaise, db) : null;
    const discountPaise = coupon?.discountPaise ?? 0;
    const shares = splitAmount(
      discountPaise,
      list.map((s) => s.subtotalPaise),
    );
    list.forEach((s, i) => (s.discountPaise = shares[i]!));
    const totalPaise = subtotalPaise + deliveryPaise - discountPaise;
    const missing = items.filter((i) => !byId.has(i.variantId)).map((i) => i.variantId);
    return {
      vendorIds,
      couponId: coupon?.id ?? null,
      ownerIds: new Set(rows.map((r) => r.product.vendor.userId)),
      quote: {
        shops: list,
        missing,
        mrpPaise,
        subtotalPaise,
        deliveryPaise,
        discountPaise,
        coupon: coupon?.applied ?? null,
        totalPaise,
        canOrder:
          totalPaise > 0 && !missing.length && list.every((s) => s.lines.every((l) => !l.problem)),
        cod: {
          allowed: settings.codEnabled && totalPaise <= settings.codMaxPaise,
          maxPaise: settings.codMaxPaise,
        },
        online: {
          allowed:
            settings.onlineEnabled &&
            this.refunds.setup().mode !== 'off' &&
            totalPaise <= MAX_ONLINE_PAISE,
        },
      },
    };
  }
}
