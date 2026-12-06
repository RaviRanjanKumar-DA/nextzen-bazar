import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SUPER_ADMIN } from '@nextzen/shared';
import { Prisma } from '@prisma/client';
import { AccessService } from '../access/access.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

const listSelect = {
  id: true,
  phone: true,
  email: true,
  name: true,
  status: true,
  locale: true,
  createdAt: true,
  lastLoginAt: true,
  roles: { select: { role: { select: { key: true } } } },
} satisfies Prisma.UserSelect;

type ListedUser = Prisma.UserGetPayload<{ select: typeof listSelect }>;
const flatten = ({ roles, ...u }: ListedUser) => ({
  ...u,
  roles: roles.map((r) => r.role.key).sort(),
});

export interface UserListQuery {
  q?: string;
  role?: string;
  status?: 'active' | 'blocked' | 'deleted';
  page: number;
  pageSize: number;
}

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  async list(query: UserListQuery) {
    const q = query.q?.trim();
    const where: Prisma.UserWhereInput = {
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

  async get(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: listSelect });
    if (!user) throw new NotFoundException('User not found');
    return flatten(user);
  }

  async grantRole(actorId: string, userId: string, roleKey: string) {
    if (roleKey === SUPER_ADMIN)
      throw new ForbiddenException('Super Admin cannot be given through the app');
    const [user, role] = await Promise.all([this.get(userId), this.findRole(roleKey)]);
    const { actor, isOwner } = await this.checkTarget(actorId, user);
    if (roleKey === 'admin' && !isOwner)
      throw new ForbiddenException('Only the Super Admin can make someone an Admin');
    if (!isOwner) {
      const rolePerms = await this.prisma.rolePermission.findMany({
        where: { roleId: role.id },
        select: { permission: { select: { key: true } } },
      });
      if (rolePerms.some((p) => !actor.permissions.includes(p.permission.key)))
        throw new ForbiddenException('You cannot give a role that has permissions you do not have');
    }
    if (user.roles.includes(roleKey)) return user;
    await this.prisma.$transaction(async (tx) => {
      await tx.userRole.create({ data: { userId, roleId: role.id, grantedBy: actorId } });
      await this.audit.record(
        {
          action: 'user.role.grant',
          entityType: 'user',
          entityId: userId,
          before: { roles: user.roles },
          after: { roles: [...user.roles, roleKey].sort() },
        },
        tx,
      );
    });
    await this.access.invalidate(userId);
    return this.get(userId);
  }

  async revokeRole(actorId: string, userId: string, roleKey: string) {
    if (roleKey === SUPER_ADMIN)
      throw new ForbiddenException('The Super Admin role cannot be removed');
    const [user, role] = await Promise.all([this.get(userId), this.findRole(roleKey)]);
    await this.checkTarget(actorId, user);
    if (actorId === userId && roleKey === 'admin')
      throw new BadRequestException('You cannot remove your own admin role');
    if (!user.roles.includes(roleKey)) return user;
    if (user.roles.length === 1)
      throw new BadRequestException('A user must keep at least one role');
    await this.prisma.$transaction(async (tx) => {
      await tx.userRole.delete({ where: { userId_roleId: { userId, roleId: role.id } } });
      await this.audit.record(
        {
          action: 'user.role.revoke',
          entityType: 'user',
          entityId: userId,
          before: { roles: user.roles },
          after: { roles: user.roles.filter((r) => r !== roleKey) },
        },
        tx,
      );
    });
    await this.access.invalidate(userId);
    return this.get(userId);
  }

  /** Blocks the account, ends all its sessions, and takes effect on the user's next request. */
  async block(actorId: string, userId: string, reason: string) {
    if (actorId === userId) throw new BadRequestException('You cannot block your own account');
    const user = await this.get(userId);
    await this.checkTarget(actorId, user);
    if (user.status === 'blocked') return user;
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { status: 'blocked' } });
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.record(
        {
          action: 'user.block',
          entityType: 'user',
          entityId: userId,
          before: { status: user.status },
          after: { status: 'blocked', reason },
        },
        tx,
      );
    });
    await this.access.invalidate(userId);
    return this.get(userId);
  }

  async unblock(userId: string) {
    const user = await this.get(userId);
    if (user.status !== 'blocked') return user;
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { status: 'active' } });
      await this.audit.record(
        {
          action: 'user.unblock',
          entityType: 'user',
          entityId: userId,
          before: { status: 'blocked' },
          after: { status: 'active' },
        },
        tx,
      );
    });
    await this.access.invalidate(userId);
    return this.get(userId);
  }

  async auditLogs(f: {
    entityType?: string;
    entityId?: string;
    actorId?: string;
    action?: string;
    page: number;
    pageSize: number;
  }) {
    const where: Prisma.AuditLogWhereInput = {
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
  private async checkTarget(actorId: string, user: { id: string; roles: string[] }) {
    const actor = await this.access.get(actorId);
    if (!actor) throw new ForbiddenException();
    const isOwner = actor.roles.includes(SUPER_ADMIN);
    if (actorId !== user.id) {
      if (user.roles.includes(SUPER_ADMIN))
        throw new ForbiddenException('The Super Admin cannot be changed');
      if (user.roles.includes('admin') && !isOwner)
        throw new ForbiddenException('Only the Super Admin can change an Admin');
    }
    return { actor, isOwner };
  }

  private async findRole(key: string) {
    const role = await this.prisma.role.findUnique({ where: { key } });
    if (!role) throw new BadRequestException(`Unknown role "${key}"`);
    return role;
  }
}
