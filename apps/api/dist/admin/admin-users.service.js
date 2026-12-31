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
exports.AdminUsersService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const access_service_1 = require("../access/access.service");
const audit_service_1 = require("../audit/audit.service");
const two_factor_service_1 = require("../auth/two-factor.service");
const prisma_service_1 = require("../prisma/prisma.service");
const listSelect = {
    id: true,
    phone: true,
    email: true,
    name: true,
    status: true,
    locale: true,
    createdAt: true,
    lastLoginAt: true,
    totpEnabledAt: true,
    roles: { select: { role: { select: { key: true } } } },
};
const flatten = ({ roles, totpEnabledAt, ...u }) => ({
    ...u,
    twoFactorEnabled: Boolean(totpEnabledAt),
    roles: roles.map((r) => r.role.key).sort(),
});
let AdminUsersService = class AdminUsersService {
    prisma;
    access;
    audit;
    twoFactor;
    constructor(prisma, access, audit, twoFactor) {
        this.prisma = prisma;
        this.access = access;
        this.audit = audit;
        this.twoFactor = twoFactor;
    }
    async list(query) {
        const q = query.q?.trim();
        const where = {
            ...(query.status ? { status: query.status } : {}),
            ...(query.role ? { roles: { some: { role: { key: query.role } } } } : {}),
            ...(q
                ? {
                    OR: [
                        { phone: { contains: q.replace(/\s/g, '') } },
                        { email: { contains: q, mode: 'insensitive' } },
                        { name: { contains: q, mode: 'insensitive' } },
                    ],
                }
                : {}),
        };
        const [total, rows] = await this.prisma.$transaction([
            this.prisma.user.count({ where }),
            this.prisma.user.findMany({
                where,
                select: listSelect,
                orderBy: { createdAt: 'desc' },
                skip: (query.page - 1) * query.pageSize,
                take: query.pageSize,
            }),
        ]);
        return { items: rows.map(flatten), page: query.page, pageSize: query.pageSize, total };
    }
    async get(id) {
        const user = await this.prisma.user.findUnique({ where: { id }, select: listSelect });
        if (!user)
            throw new common_1.NotFoundException('User not found');
        return flatten(user);
    }
    /**
     * Adds a staff member by phone before their first login. They log in with the usual
     * OTP and land with these roles. Same rules as giving a role.
     */
    async invite(actorId, b) {
        if (await this.prisma.user.findUnique({ where: { phone: b.phone } }))
            throw new common_1.ConflictException('This number is already registered. Find them in the list and give the role there.');
        const roleKeys = [...new Set(['customer', ...b.roles])];
        const roles = await Promise.all(roleKeys.map((key) => this.checkGrant(actorId, key)));
        const user = await this.prisma.$transaction(async (tx) => {
            const u = await tx.user.create({
                data: {
                    phone: b.phone,
                    name: b.name,
                    referralCode: (0, node_crypto_1.randomBytes)(5).toString('hex').toUpperCase().slice(0, 8),
                    identities: { create: { provider: 'phone', providerId: b.phone } },
                    roles: { create: roles.map((r) => ({ roleId: r.id, grantedBy: actorId })) },
                    wallet: { create: {} },
                },
            });
            await this.audit.record({
                action: 'user.invite',
                entityType: 'user',
                entityId: u.id,
                after: { phone: b.phone, name: b.name ?? null, roles: roleKeys.sort() },
            }, tx);
            return u;
        });
        return this.get(user.id);
    }
    /** Turns 2-step off for someone who lost their phone (they set it up again). */
    async resetTwoFactor(actorId, userId) {
        const user = await this.get(userId);
        if (actorId === userId)
            throw new common_1.BadRequestException('Use Account → Security to change your own 2-step');
        await this.checkTarget(actorId, user);
        await this.twoFactor.reset(userId, actorId);
        await this.access.invalidate(userId);
        return this.get(userId);
    }
    async grantRole(actorId, userId, roleKey) {
        const user = await this.get(userId);
        await this.checkTarget(actorId, user);
        const role = await this.checkGrant(actorId, roleKey);
        if (user.roles.includes(roleKey))
            return user;
        await this.prisma.$transaction(async (tx) => {
            await tx.userRole.create({ data: { userId, roleId: role.id, grantedBy: actorId } });
            await this.audit.record({
                action: 'user.role.grant',
                entityType: 'user',
                entityId: userId,
                before: { roles: user.roles },
                after: { roles: [...user.roles, roleKey].sort() },
            }, tx);
        });
        await this.access.invalidate(userId);
        return this.get(userId);
    }
    async revokeRole(actorId, userId, roleKey) {
        if (roleKey === shared_1.SUPER_ADMIN)
            throw new common_1.ForbiddenException('The Super Admin role cannot be removed');
        const [user, role] = await Promise.all([this.get(userId), this.findRole(roleKey)]);
        await this.checkTarget(actorId, user);
        if (actorId === userId && roleKey === 'admin')
            throw new common_1.BadRequestException('You cannot remove your own admin role');
        if (!user.roles.includes(roleKey))
            return user;
        if (user.roles.length === 1)
            throw new common_1.BadRequestException('A user must keep at least one role');
        await this.prisma.$transaction(async (tx) => {
            await tx.userRole.delete({ where: { userId_roleId: { userId, roleId: role.id } } });
            await this.audit.record({
                action: 'user.role.revoke',
                entityType: 'user',
                entityId: userId,
                before: { roles: user.roles },
                after: { roles: user.roles.filter((r) => r !== roleKey) },
            }, tx);
        });
        await this.access.invalidate(userId);
        return this.get(userId);
    }
    /** Blocks the account, ends all its sessions, and takes effect on the user's next request. */
    async block(actorId, userId, reason) {
        if (actorId === userId)
            throw new common_1.BadRequestException('You cannot block your own account');
        const user = await this.get(userId);
        await this.checkTarget(actorId, user);
        if (user.status === 'blocked')
            return user;
        await this.prisma.$transaction(async (tx) => {
            await tx.user.update({ where: { id: userId }, data: { status: 'blocked' } });
            await tx.refreshToken.updateMany({
                where: { userId, revokedAt: null },
                data: { revokedAt: new Date() },
            });
            await this.audit.record({
                action: 'user.block',
                entityType: 'user',
                entityId: userId,
                before: { status: user.status },
                after: { status: 'blocked', reason },
            }, tx);
        });
        await this.access.invalidate(userId);
        return this.get(userId);
    }
    async unblock(userId) {
        const user = await this.get(userId);
        if (user.status !== 'blocked')
            return user;
        await this.prisma.$transaction(async (tx) => {
            await tx.user.update({ where: { id: userId }, data: { status: 'active' } });
            await this.audit.record({
                action: 'user.unblock',
                entityType: 'user',
                entityId: userId,
                before: { status: 'blocked' },
                after: { status: 'active' },
            }, tx);
        });
        await this.access.invalidate(userId);
        return this.get(userId);
    }
    async auditLogs(f) {
        const where = {
            ...(f.entityType ? { entityType: f.entityType } : {}),
            ...(f.entityId ? { entityId: f.entityId } : {}),
            ...(f.actorId ? { actorId: f.actorId } : {}),
            ...(f.action ? { action: { startsWith: f.action } } : {}),
        };
        const [total, items] = await this.prisma.$transaction([
            this.prisma.auditLog.count({ where }),
            this.prisma.auditLog.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip: (f.page - 1) * f.pageSize,
                take: f.pageSize,
                include: { actor: { select: { id: true, name: true, phone: true } } },
            }),
        ]);
        return { items, page: f.page, pageSize: f.pageSize, total };
    }
    /** The Super Admin can't be changed by anyone else; Admins only by the Super Admin. */
    async checkTarget(actorId, user) {
        const actor = await this.access.get(actorId);
        if (!actor)
            throw new common_1.ForbiddenException();
        const isOwner = actor.roles.includes(shared_1.SUPER_ADMIN);
        if (actorId !== user.id) {
            if (user.roles.includes(shared_1.SUPER_ADMIN))
                throw new common_1.ForbiddenException('The Super Admin cannot be changed');
            if (user.roles.includes('admin') && !isOwner)
                throw new common_1.ForbiddenException('Only the Super Admin can change an Admin');
        }
        return { actor, isOwner };
    }
    /** Can this actor give this role? Returns the role. */
    async checkGrant(actorId, roleKey) {
        if (roleKey === shared_1.SUPER_ADMIN)
            throw new common_1.ForbiddenException('Super Admin cannot be given through the app');
        const role = await this.findRole(roleKey);
        const actor = await this.access.get(actorId);
        if (!actor)
            throw new common_1.ForbiddenException();
        const isOwner = actor.roles.includes(shared_1.SUPER_ADMIN);
        if (roleKey === 'admin' && !isOwner)
            throw new common_1.ForbiddenException('Only the Super Admin can make someone an Admin');
        if (!isOwner) {
            const rolePerms = await this.prisma.rolePermission.findMany({
                where: { roleId: role.id },
                select: { permission: { select: { key: true } } },
            });
            if (rolePerms.some((p) => !actor.permissions.includes(p.permission.key)))
                throw new common_1.ForbiddenException('You cannot give a role that has permissions you do not have');
        }
        return role;
    }
    async findRole(key) {
        const role = await this.prisma.role.findUnique({ where: { key } });
        if (!role)
            throw new common_1.BadRequestException(`Unknown role "${key}"`);
        return role;
    }
};
exports.AdminUsersService = AdminUsersService;
exports.AdminUsersService = AdminUsersService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        access_service_1.AccessService,
        audit_service_1.AuditService,
        two_factor_service_1.TwoFactorService])
], AdminUsersService);
//# sourceMappingURL=admin-users.service.js.map