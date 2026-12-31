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
exports.AdminRolesService = void 0;
exports.roleKeyFrom = roleKeyFrom;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const shared_1 = require("@nextzen/shared");
const access_service_1 = require("../access/access.service");
const audit_service_1 = require("../audit/audit.service");
const prisma_service_1 = require("../prisma/prisma.service");
const order = (key) => {
    const i = shared_1.SYSTEM_ROLES.indexOf(key);
    return i === -1 ? 100 : i;
};
/** "Field Sales Team" → "field_sales_team"; Hindi-only names get "role_xxxxxx". */
function roleKeyFrom(name) {
    const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40);
    return /^[a-z][a-z0-9_]{2,39}$/.test(slug) ? slug : `role_${(0, node_crypto_1.randomBytes)(3).toString('hex')}`;
}
/** Roles & permissions. Rule everywhere: you can only hand out permissions you hold yourself. */
let AdminRolesService = class AdminRolesService {
    prisma;
    access;
    audit;
    constructor(prisma, access, audit) {
        this.prisma = prisma;
        this.access = access;
        this.audit = audit;
    }
    async permissions() {
        return this.prisma.permission.findMany({
            select: { key: true, description: true },
            orderBy: { key: 'asc' },
        });
    }
    async list() {
        const roles = await this.prisma.role.findMany({
            include: {
                permissions: { select: { permission: { select: { key: true } } } },
                _count: { select: { users: true } },
            },
        });
        return roles
            .map((r) => ({
            key: r.key,
            name: r.name,
            description: r.description,
            isSystem: r.isSystem,
            permissions: r.permissions.map((p) => p.permission.key).sort(),
            userCount: r._count.users,
        }))
            .sort((a, b) => order(a.key) - order(b.key) || a.name.localeCompare(b.name));
    }
    async get(key) {
        const role = (await this.list()).find((r) => r.key === key);
        if (!role)
            throw new common_1.NotFoundException('Role not found');
        return role;
    }
    async create(actorId, body) {
        const key = body.key ?? roleKeyFrom(body.name);
        if (await this.prisma.role.findUnique({ where: { key } }))
            throw new common_1.ConflictException(`A role with key "${key}" already exists`);
        const permIds = await this.checkPermissions(actorId, body.permissions);
        await this.prisma.$transaction(async (tx) => {
            const role = await tx.role.create({
                data: { key, name: body.name, description: body.description, isSystem: false },
            });
            await tx.rolePermission.createMany({
                data: permIds.map((permissionId) => ({ roleId: role.id, permissionId })),
            });
            await this.audit.record({
                action: 'role.create',
                entityType: 'role',
                entityId: key,
                after: { name: body.name, permissions: [...body.permissions].sort() },
            }, tx);
        });
        return this.get(key);
    }
    async update(actorId, key, body) {
        if (key === shared_1.SUPER_ADMIN)
            throw new common_1.ForbiddenException('Super Admin always has every permission');
        const before = await this.get(key);
        const actor = await this.access.get(actorId);
        if (key === 'admin' && !actor?.roles.includes(shared_1.SUPER_ADMIN))
            throw new common_1.ForbiddenException('Only the Super Admin can change the Admin role');
        let permIds;
        if (body.permissions) {
            const next = new Set(body.permissions);
            const changed = [
                ...body.permissions.filter((p) => !before.permissions.includes(p)),
                ...before.permissions.filter((p) => !next.has(p)),
            ];
            await this.checkPermissions(actorId, changed); // can't add or remove what you don't hold
            permIds = await this.checkPermissions(actorId, [...next], true);
        }
        const role = await this.prisma.role.findUniqueOrThrow({ where: { key } });
        await this.prisma.$transaction(async (tx) => {
            await tx.role.update({
                where: { id: role.id },
                data: { name: body.name, description: body.description },
            });
            if (permIds) {
                await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
                await tx.rolePermission.createMany({
                    data: permIds.map((permissionId) => ({ roleId: role.id, permissionId })),
                });
            }
            await this.audit.record({
                action: 'role.update',
                entityType: 'role',
                entityId: key,
                before: { name: before.name, permissions: before.permissions },
                after: {
                    name: body.name ?? before.name,
                    permissions: body.permissions?.sort() ?? before.permissions,
                },
            }, tx);
        });
        await this.invalidateHolders(role.id); // takes effect on the holders' next request
        return this.get(key);
    }
    async remove(key) {
        const role = await this.get(key);
        if (role.isSystem)
            throw new common_1.BadRequestException('Built-in roles cannot be deleted');
        if (role.userCount > 0)
            throw new common_1.ConflictException(`Remove this role from ${role.userCount} user(s) first`);
        await this.prisma.$transaction(async (tx) => {
            await tx.role.delete({ where: { key } });
            await this.audit.record({ action: 'role.delete', entityType: 'role', entityId: key, before: role }, tx);
        });
    }
    /** Unknown permissions → 400; permissions the actor lacks → 403. Returns permission ids. */
    async checkPermissions(actorId, keys, skipHeld = false) {
        const found = await this.prisma.permission.findMany({ where: { key: { in: keys } } });
        const unknown = keys.filter((k) => !found.some((p) => p.key === k));
        if (unknown.length)
            throw new common_1.BadRequestException(`Unknown permission(s): ${unknown.join(', ')}`);
        if (!skipHeld) {
            const actor = await this.access.get(actorId);
            const missing = keys.filter((k) => !actor?.permissions.includes(k));
            if (missing.length)
                throw new common_1.ForbiddenException(`You do not hold: ${missing.join(', ')}`);
        }
        return found.map((p) => p.id);
    }
    async invalidateHolders(roleId) {
        const holders = await this.prisma.userRole.findMany({
            where: { roleId },
            select: { userId: true },
        });
        await Promise.all(holders.map((h) => this.access.invalidate(h.userId)));
    }
};
exports.AdminRolesService = AdminRolesService;
exports.AdminRolesService = AdminRolesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        access_service_1.AccessService,
        audit_service_1.AuditService])
], AdminRolesService);
//# sourceMappingURL=admin-roles.service.js.map