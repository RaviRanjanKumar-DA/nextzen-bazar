import { Injectable } from '@nestjs/common';
import { STAFF_ROLES, istDateKey, istStartOfDay, type DashboardStats } from '@nextzen/shared';
import { MaintenanceService } from '../access/maintenance.service';
import { PrismaService } from '../prisma/prisma.service';

/** Today's numbers for the admin home page ("today" = the IST calendar day). */
@Injectable()
export class AdminDashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly maintenance: MaintenanceService,
  ) {}

  async stats(): Promise<DashboardStats> {
    const since = istStartOfDay();
    const staffWhere = {
      deletedAt: null,
      roles: { some: { role: { key: { in: [...STAFF_ROLES] } } } },
    };
    const [newUsers, logins, total, blocked, staff, noTotp, activeCities, recent, m] =
      await Promise.all([
        this.prisma.user.count({ where: { createdAt: { gte: since } } }),
        this.prisma.auditLog.count({
          where: { createdAt: { gte: since }, action: { startsWith: 'auth.login.' } },
        }),
        this.prisma.user.count({ where: { deletedAt: null } }),
        this.prisma.user.count({ where: { status: 'blocked' } }),
        this.prisma.user.count({ where: staffWhere }),
        this.prisma.user.findMany({
          where: { ...staffWhere, status: 'active', totpEnabledAt: null },
          select: {
            id: true,
            name: true,
            phone: true,
            roles: { select: { role: { select: { key: true } } } },
          },
          orderBy: { createdAt: 'asc' },
          take: 20,
        }),
        this.prisma.city.count({ where: { isActive: true } }),
        this.prisma.auditLog.findMany({
          orderBy: { createdAt: 'desc' },
          take: 8,
          select: { id: true, action: true, createdAt: true, actor: { select: { name: true } } },
        }),
        this.maintenance.get(),
      ]);
    return {
      today: { newUsers, logins, date: istDateKey(new Date()) },
      users: { total, blocked, staff },
      staffWithout2fa: noTotp.map((u) => ({
        id: u.id,
        name: u.name,
        phone: u.phone,
        roles: u.roles.map((r) => r.role.key).sort(),
      })),
      maintenance: m.enabled,
      activeCities,
      recent: recent.map((r) => ({
        id: r.id,
        action: r.action,
        createdAt: r.createdAt.toISOString(),
        actorName: r.actor?.name ?? null,
      })),
    };
  }
}
