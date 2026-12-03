import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import jwt from 'jsonwebtoken';
import type { AuthTokens } from '@nextzen/shared';
import { ENV, type Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';

export interface AccessPayload {
  sub: string;
  roles: string[];
  typ: 'access';
}

export interface ClientInfo {
  ip?: string;
  userAgent?: string;
}

/**
 * Access token: short-lived JWT (HS256) carrying user id + roles.
 * Refresh token: random opaque string, stored only as an HMAC, rotated on every use.
 * Re-using an already-rotated refresh token revokes the whole token family (theft protection).
 */
@Injectable()
export class TokenService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
  ) {}

  signAccess(userId: string, roles: string[]): string {
    const payload: AccessPayload = { sub: userId, roles, typ: 'access' };
    return jwt.sign(payload, this.env.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      expiresIn: this.env.JWT_ACCESS_TTL,
      issuer: 'nextzen-api',
    });
  }

  verifyAccess(token: string): AccessPayload {
    try {
      const p = jwt.verify(token, this.env.JWT_ACCESS_SECRET, {
        algorithms: ['HS256'],
        issuer: 'nextzen-api',
      }) as AccessPayload;
      if (p.typ !== 'access') throw new Error('wrong type');
      return p;
    } catch {
      throw new UnauthorizedException('Session expired. Please log in again.');
    }
  }

  /** New login → new token family. */
  async issue(
    userId: string,
    roles: string[],
    client: ClientInfo,
    familyId: string = randomUUID(),
  ): Promise<AuthTokens & { refreshId: string }> {
    const refreshToken = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + this.env.JWT_REFRESH_TTL * 1000);
    const row = await this.prisma.refreshToken.create({
      data: {
        userId,
        familyId,
        tokenHash: this.hash(refreshToken),
        expiresAt,
        ip: client.ip?.slice(0, 45),
        userAgent: client.userAgent?.slice(0, 255),
      },
    });
    return {
      accessToken: this.signAccess(userId, roles),
      accessTokenExpiresIn: this.env.JWT_ACCESS_TTL,
      refreshToken,
      refreshTokenExpiresAt: expiresAt.toISOString(),
      refreshId: row.id,
    };
  }

  /** Validates and rotates a refresh token. Returns the user id; caller issues the new pair. */
  async consume(
    refreshToken: string,
  ): Promise<{ userId: string; familyId: string; oldId: string }> {
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hash(refreshToken) },
    });
    if (!row) throw new UnauthorizedException('Session expired. Please log in again.');

    if (row.revokedAt) {
      // Reuse of a rotated token → likely stolen. Kill the whole family.
      await this.revokeFamily(row.familyId);
      await this.prisma.auditLog.create({
        data: {
          actorId: row.userId,
          action: 'auth.refresh.reuse_detected',
          entityType: 'refresh_token',
          entityId: row.familyId,
        },
      });
      throw new UnauthorizedException('Session expired. Please log in again.');
    }
    if (row.expiresAt <= new Date())
      throw new UnauthorizedException('Session expired. Please log in again.');

    // Atomic claim: only one concurrent request can rotate this token.
    const claimed = await this.prisma.refreshToken.updateMany({
      where: { id: row.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (claimed.count !== 1) {
      await this.revokeFamily(row.familyId);
      throw new UnauthorizedException('Session expired. Please log in again.');
    }
    return { userId: row.userId, familyId: row.familyId, oldId: row.id };
  }

  async linkReplacement(oldId: string, newId: string): Promise<void> {
    await this.prisma.refreshToken.update({ where: { id: oldId }, data: { replacedById: newId } });
  }

  async revokeByToken(refreshToken: string): Promise<void> {
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hash(refreshToken) },
    });
    if (row) await this.revokeFamily(row.familyId);
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private hash(token: string): string {
    return createHmac('sha256', this.env.JWT_REFRESH_SECRET).update(token).digest('hex');
  }
}
