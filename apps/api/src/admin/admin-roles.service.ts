import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  SUPER_ADMIN,
  SYSTEM_ROLES,
  type AdminRole,
  type PermissionInfo,
  type RoleCreate,
  type RoleUpdate,
} from '@nextzen/shared';
import { AccessService } from '../access/access.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

const order = (key: string) => {
  const i = (SYSTEM_ROLES as readonly string[]).indexOf(key);
  return i === -1 ? 100 : i;
};
/** "Field Sales Team" → "field_sales_team"; Hindi-only names get "role_xxxxxx". */
export function roleKeyFrom(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return /^[a-z][a-z0-9_]{2,39}$/.test(slug) ? slug : `role_${randomBytes(3).toString('hex')}`;
}

/** Roles & permissions. Rule everywhere: you can only hand out permissions you hold yourself. */
@Injectable()
export class AdminRolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  async permissions(): Promise<PermissionInfo[]> {
    return this.prisma.permission.findMany({
      select: { key: true, description: true },
      orderBy: { key: 'asc' },
    });
  }

  async list(): Promise<AdminRole[]> {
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

  async get(key: string): Promise<AdminRole> {
    const role = (await this.list()).find((r) => r.key === key);
    if (!role) throw new NotFoundException('Role not found');
    return role;
  }

  async create(actorId: string, body: RoleCreate): Promise<AdminRole> {
    const key = body.key ?? roleKeyFrom(body.name);
    if (await this.prisma.role.findUnique({ where: { key } }))
      throw new ConflictException(`A role with key "${key}" already exists`);
    const permIds = await this.checkPermissions(actorId, body.permissions);
    await this.prisma.$transaction(async (tx) => {
      const role = await tx.role.create({
        data: { key, name: body.name, description: body.description, isSystem: false },
      });
      await tx.rolePermission.createMany({
        data: permIds.map((permissionId) => ({ roleId: role.id, permissionId })),
      });
      await this.audit.record(
        {
          action: 'role.create',
          entityType: 'role',
          entityId: key,
          after: { name: body.name, permissions: [...body.permissions].sort() },
        },
        tx,
      );
    });
    return this.get(key);
  }

  async update(actorId: string, key: string, body: RoleUpdate): Promise<AdminRole> {
    if (key === SUPER_ADMIN)
      throw new ForbiddenException('Super Admin always has every permission');
    const before = await this.get(key);
    const actor = await this.access.get(actorId);
    if (key === 'admin' && !actor?.roles.includes(SUPER_ADMIN))
      throw new ForbiddenException('Only the Super Admin can change the Admin role');

    let permIds: string[] | undefined;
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
      await this.audit.record(
        {
          action: 'role.update',
          entityType: 'role',
          entityId: key,
          before: { name: before.name, permissions: before.permissions },
          after: {
            name: body.name ?? before.name,
            permissions: body.permissions?.sort() ?? before.permissions,
          },
        },
        tx,
      );
    });
    await this.invalidateHolders(role.id); // takes effect on the holders' next request
    return this.get(key);
  }

  async remove(key: string): Promise<void> {
    const role = await this.get(key);
    if (role.isSystem) throw new BadRequestException('Built-in roles cannot be deleted');
    if (role.userCount > 0)
      throw new ConflictException(`Remove this role from ${role.userCount} user(s) first`);
    await this.prisma.$transaction(async (tx) => {
      await tx.role.delete({ where: { key } });
      await this.audit.record(
        { action: 'role.delete', entityType: 'role', entityId: key, before: role },
        tx,
      );
    });
  }

  /** Unknown permissions → 400; permissions the actor lacks → 403. Returns permission ids. */
  private async checkPermissions(actorId: string, keys: string[], skipHeld = false) {
    const found = await this.prisma.permission.findMany({ where: { key: { in: keys } } });
    const unknown = keys.filter((k) => !found.some((p) => p.key === k));
    if (unknown.length)
      throw new BadRequestException(`Unknown permission(s): ${unknown.join(', ')}`);
    if (!skipHeld) {
      const actor = await this.access.get(actorId);
      const missing = keys.filter((k) => !actor?.permissions.includes(k));
      if (missing.length) throw new ForbiddenException(`You do not hold: ${missing.join(', ')}`);
    }
    return found.map((p) => p.id);
  }

  private async invalidateHolders(roleId: string) {
    const holders = await this.prisma.userRole.findMany({
      where: { roleId },
      select: { userId: true },
    });
    await Promise.all(holders.map((h) => this.access.invalidate(h.userId)));
  }
}
