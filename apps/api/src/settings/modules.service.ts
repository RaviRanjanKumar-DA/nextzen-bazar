import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  MODULES,
  type AdminModules,
  type CityModules,
  type ModuleFlagUpdate,
  type ModuleKey,
} from '@nextzen/shared';
import type Redis from 'ioredis';
import { Inject } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';

const isModule = (m: string): m is ModuleKey => (MODULES as readonly string[]).includes(m);

/**
 * Which modules are on in which city. A city's own switch wins; otherwise the
 * "all cities" default (cityId = null) applies; otherwise off.
 */
@Injectable()
export class ModulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async admin(): Promise<AdminModules> {
    const [cities, flags] = await Promise.all([
      this.prisma.city.findMany({
        orderBy: [{ isActive: 'desc' }, { nameEn: 'asc' }],
        select: { id: true, slug: true, nameEn: true, nameHi: true, state: true, isActive: true },
      }),
      this.prisma.featureFlag.findMany({ select: { module: true, cityId: true, enabled: true } }),
    ]);
    return {
      modules: [...MODULES],
      cities,
      flags: flags.filter((f): f is AdminModules['flags'][number] => isModule(f.module)),
    };
  }

  /** Live cities with their switched-on modules (public, in /site). */
  async cityModules(): Promise<CityModules[]> {
    const [cities, flags] = await Promise.all([
      this.prisma.city.findMany({ where: { isActive: true }, orderBy: { nameEn: 'asc' } }),
      this.prisma.featureFlag.findMany(),
    ]);
    const global = new Map(flags.filter((f) => !f.cityId).map((f) => [f.module, f.enabled]));
    return cities.map((c) => {
      const own = new Map(flags.filter((f) => f.cityId === c.id).map((f) => [f.module, f.enabled]));
      return {
        slug: c.slug,
        nameEn: c.nameEn,
        nameHi: c.nameHi,
        modules: MODULES.filter((m) => own.get(m) ?? global.get(m) ?? false),
      };
    });
  }

  async setFlag(b: ModuleFlagUpdate): Promise<AdminModules> {
    if (b.cityId && !(await this.prisma.city.findUnique({ where: { id: b.cityId } })))
      throw new BadRequestException('Unknown city');
    // (module, null) can't use the compound unique in Postgres, so find first.
    const existing = await this.prisma.featureFlag.findFirst({
      where: { module: b.module, cityId: b.cityId },
    });
    if (existing?.enabled === b.enabled) return this.admin();
    await this.prisma.$transaction(async (tx) => {
      if (existing)
        await tx.featureFlag.update({ where: { id: existing.id }, data: { enabled: b.enabled } });
      else await tx.featureFlag.create({ data: b });
      await this.audit.record(
        {
          action: 'settings.module.update',
          entityType: 'feature_flag',
          entityId: `${b.module}:${b.cityId ?? 'all'}`,
          before: { enabled: existing?.enabled ?? null },
          after: { enabled: b.enabled },
        },
        tx,
      );
    });
    await this.redis.del('site:info');
    return this.admin();
  }

  async setCityActive(id: string, isActive: boolean): Promise<AdminModules> {
    const city = await this.prisma.city.findUnique({ where: { id } });
    if (!city) throw new NotFoundException('City not found');
    if (city.isActive !== isActive) {
      await this.prisma.$transaction(async (tx) => {
        await tx.city.update({ where: { id }, data: { isActive } });
        await this.audit.record(
          {
            action: isActive ? 'city.activate' : 'city.deactivate',
            entityType: 'city',
            entityId: id,
            before: { isActive: city.isActive },
            after: { isActive },
          },
          tx,
        );
      });
      await this.redis.del('site:info');
    }
    return this.admin();
  }
}
