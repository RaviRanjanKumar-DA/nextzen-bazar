import { randomBytes } from 'node:crypto';
import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthResult, AuthUser } from '@nextzen/shared';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleVerifier } from './google.verifier';
import { OtpService } from './otp.service';
import { TokenService, type ClientInfo } from './token.service';

const userInclude = { roles: { include: { role: true } } } satisfies Prisma.UserInclude;
type UserWithRoles = Prisma.UserGetPayload<{ include: typeof userInclude }>;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly otp: OtpService,
    private readonly tokens: TokenService,
    private readonly google: GoogleVerifier,
  ) {}

  async loginWithOtp(phone: string, code: string, client: ClientInfo): Promise<AuthResult> {
    await this.otp.verify(phone, code);

    let isNewUser = false;
    let user = await this.prisma.user.findUnique({ where: { phone }, include: userInclude });
    if (!user) {
      user = await this.createUser(
        { phone, phoneVerifiedAt: new Date() },
        { provider: 'phone', providerId: phone },
      );
      isNewUser = true;
    } else if (!user.phoneVerifiedAt) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { phoneVerifiedAt: new Date() },
      });
    }
    return this.finishLogin(user, isNewUser, 'auth.login.otp', client);
  }

  async loginWithGoogle(idToken: string, client: ClientInfo): Promise<AuthResult> {
    const g = await this.google.verify(idToken);
    if (!g.emailVerified) throw new UnauthorizedException('Your Google email is not verified');

    let isNewUser = false;
    const identity = await this.prisma.userIdentity.findUnique({
      where: { provider_providerId: { provider: 'google', providerId: g.sub } },
      include: { user: { include: userInclude } },
    });
    let user = identity?.user ?? null;

    if (!user) {
      // Same verified email already registered → link Google to that account.
      const byEmail = await this.prisma.user.findUnique({
        where: { email: g.email },
        include: userInclude,
      });
      if (byEmail) {
        await this.prisma.userIdentity.create({
          data: { userId: byEmail.id, provider: 'google', providerId: g.sub },
        });
        user = byEmail;
      } else {
        user = await this.createUser(
          { email: g.email, emailVerifiedAt: new Date(), name: g.name },
          { provider: 'google', providerId: g.sub },
        );
        isNewUser = true;
      }
    }
    return this.finishLogin(user, isNewUser, 'auth.login.google', client);
  }

  async refresh(refreshToken: string, client: ClientInfo): Promise<AuthResult> {
    const { userId, familyId, oldId } = await this.tokens.consume(refreshToken);
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: userInclude,
    });
    this.assertActive(user);
    const roles = user.roles.map((r) => r.role.key);
    const { refreshId, ...tokens } = await this.tokens.issue(user.id, roles, client, familyId);
    await this.tokens.linkReplacement(oldId, refreshId);
    return { ...tokens, user: this.toAuthUser(user), isNewUser: false };
  }

  async logout(refreshToken: string): Promise<void> {
    await this.tokens.revokeByToken(refreshToken);
  }

  async me(userId: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: userInclude });
    if (!user) throw new UnauthorizedException('Session expired. Please log in again.');
    this.assertActive(user);
    return this.toAuthUser(user);
  }

  // ─── helpers ───

  /** New users get: identity, customer role, empty wallet, referral code — in one transaction. */
  private async createUser(
    data: Pick<
      Prisma.UserCreateInput,
      'phone' | 'email' | 'name' | 'phoneVerifiedAt' | 'emailVerifiedAt'
    >,
    identity: { provider: 'phone' | 'google'; providerId: string },
  ): Promise<UserWithRoles> {
    const customer = await this.prisma.role.findUniqueOrThrow({ where: { key: 'customer' } });
    return this.prisma.user.create({
      data: {
        ...data,
        referralCode: randomBytes(5).toString('hex').toUpperCase().slice(0, 8),
        identities: { create: identity },
        roles: { create: { roleId: customer.id } },
        wallet: { create: {} },
      },
      include: userInclude,
    });
  }

  private async finishLogin(
    user: UserWithRoles,
    isNewUser: boolean,
    action: string,
    client: ClientInfo,
  ): Promise<AuthResult> {
    this.assertActive(user);
    const roles = user.roles.map((r) => r.role.key);
    const [{ refreshId: _refreshId, ...tokens }] = await Promise.all([
      this.tokens.issue(user.id, roles, client),
      this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
      this.prisma.auditLog.create({
        data: {
          actorId: user.id,
          action,
          entityType: 'user',
          entityId: user.id,
          ip: client.ip?.slice(0, 45),
          after: { isNewUser },
        },
      }),
    ]);
    return { ...tokens, user: this.toAuthUser(user), isNewUser };
  }

  private assertActive(user: { status: string }): void {
    if (user.status !== 'active')
      throw new ForbiddenException('This account is blocked. Please contact support.');
  }

  private toAuthUser(u: UserWithRoles): AuthUser {
    return {
      id: u.id,
      phone: u.phone,
      email: u.email,
      name: u.name,
      locale: u.locale,
      roles: u.roles.map((r) => r.role.key).sort(),
    };
  }
}
