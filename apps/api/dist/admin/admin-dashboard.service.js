"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminDashboardService = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const maintenance_service_1 = require("../access/maintenance.service");
const prisma_service_1 = require("../prisma/prisma.service");
/** Today's numbers for the admin home page ("today" = the IST calendar day). */
let AdminDashboardService = class AdminDashboardService {
    prisma;
    maintenance;
    constructor(prisma, maintenance) {
        this.prisma = prisma;
        this.maintenance = maintenance;
    }
    async stats() {
        const since = (0, shared_1.istStartOfDay)();
        const staffWhere = {
            deletedAt: null,
            roles: { some: { role: { key: { in: [...shared_1.STAFF_ROLES] } } } },
        };
        const [newUsers, logins, total, blocked, staff, noTotp, activeCities, recent, m] = await Promise.all([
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
            today: { newUsers, logins, date: (0, shared_1.istDateKey)(new Date()) },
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
};
exports.AdminDashboardService = AdminDashboardService;
exports.AdminDashboardService = AdminDashboardService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        maintenance_service_1.MaintenanceService])
], AdminDashboardService);
//# sourceMappingURL=admin-dashboard.service.js.map