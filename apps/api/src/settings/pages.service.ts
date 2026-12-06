import { Inject, Injectable } from '@nestjs/common';
import {
  PAGE_SLUGS,
  pageContentSchema,
  type PageContent,
  type PageSlug,
  type PublicPage,
} from '@nextzen/shared';
import type Redis from 'ioredis';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import { PAGE_DRAFTS } from './page-drafts';

const key = (slug: PageSlug) => `page.${slug}`;
const cacheKey = (slug: PageSlug) => `site:page:${slug}`;

/** Privacy, Terms, Refund, Shipping, Cancellation and About — Hindi + English, edited in Admin. */
@Injectable()
export class PagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async get(slug: PageSlug): Promise<PublicPage> {
    const cached = await this.redis.get(cacheKey(slug));
    if (cached) return JSON.parse(cached) as PublicPage;
    const row = await this.prisma.appSetting.findUnique({ where: { key: key(slug) } });
    const parsed = pageContentSchema.safeParse(row?.value);
    const page: PublicPage = parsed.success
      ? { slug, ...parsed.data, isDraft: false, updatedAt: row!.updatedAt.toISOString() }
      : { slug, ...PAGE_DRAFTS[slug], isDraft: true, updatedAt: null };
    await this.redis.set(cacheKey(slug), JSON.stringify(page), 'EX', 300);
    return page;
  }

  async list() {
    const pages = await Promise.all(PAGE_SLUGS.map((s) => this.get(s)));
    return pages.map((p) => ({
      slug: p.slug,
      title: p.en.title,
      titleHi: p.hi.title,
      isDraft: p.isDraft,
      updatedAt: p.updatedAt,
    }));
  }

  async update(actorId: string, slug: PageSlug, value: PageContent): Promise<PublicPage> {
    const before = await this.get(slug);
    await this.prisma.$transaction(async (tx) => {
      await tx.appSetting.upsert({
        where: { key: key(slug) },
        update: { value, updatedBy: actorId },
        create: { key: key(slug), value, updatedBy: actorId },
      });
      await this.audit.record(
        {
          action: 'settings.page.update',
          entityType: 'setting',
          entityId: key(slug),
          before: before.isDraft ? { draft: true } : { hi: before.hi, en: before.en },
          after: value,
        },
        tx,
      );
    });
    await this.redis.del(cacheKey(slug));
    return this.get(slug);
  }
}
