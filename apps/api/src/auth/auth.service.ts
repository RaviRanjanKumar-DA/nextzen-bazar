import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  deviceName,
  isStaff,
  type AuthResult,
  type AuthUser,
  type LoginResult,
  type PasswordChange,
  type ProfileUpdate,
} from '@nextzen/shared';
import type Redis from 'ioredis';
import { REDIS } from '../redis/redis.module';
import { hashPassword, verifyPassword } from './password';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { GoogleVerifier } from './google.verifier';
import { OtpService } from './otp.service';
import { TokenService, type ClientInfo } from './token.service';
import { TwoFactorService } from './two-factor.service';

const userInclude = { roles: { include: { role: true } } } satisfies Prisma.UserInclude;
type UserWithRoles = Prisma.UserGetPayload<{ include: typeof userInclude }>;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly otp: OtpService,
    private readonly tokens: TokenService,
    private readonly google: GoogleVerifier,
    private readonly twoFactor: TwoFactorService,
    private readonly audit: AuditService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /**
   * Staff login with mobile + password. Same message for every failure (no hint whether
   * the number exists); 5 wrong tries lock the number for 15 minutes.
   */
  async loginWithPassword(
    phone: string,
    password: string,
    client: ClientInfo,
  ): Promise<LoginResult> {
    const lockKey = `pwd:fail:${phone}`;
    const fails = Number(await this.redis.get(lockKey)) || 0;
    if (fails >= 5)
      throw new HttpException(
        'Too many wrong passwords. Try again in 15 minutes or log in with an OTP.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    const user = await this.prisma.user.findUnique({ where: { phone }, include: userInclude });
    if (!(await verifyPassword(password, user?.passwordHash ?? null)) || !user) {
      await this.redis.multi().incr(lockKey).expire(lockKey, 900).exec();
      if (user)
        await this.audit.record({
          action: 'auth.login.password_failed',
          entityType: 'user',
          entityId: user.id,
          actorId: user.id,
        });
      throw new UnauthorizedException('Wrong mobile number or password');
    }
    await this.redis.del(lockKey);
    return this.finishLogin(user, false, 'auth.login.password', client);
  }

  /** Staff set or change their password; other devices are logged out. */
  async changePassword(
    userId: string,
    sessionId: string | undefined,
    b: PasswordChange,
  ): Promise<number> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: userInclude,
    });
    if (!isStaff(user.roles.map((r) => r.role.key)))
      throw new ForbiddenException('Password login is for staff accounts');
    if (user.passwordHash && !(await verifyPassword(b.currentPassword ?? '', user.passwordHash)))
      throw new BadRequestException('Current password is wrong');
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { passwordHash: await hashPassword(b.newPassword), passwordSetAt: new Date() },
      });
      await this.audit.record(
        {
          action: user.passwordHash ? 'auth.password.change' : 'auth.password.set',
          entityType: 'user',
          entityId: userId,
        },
        tx,
      );
    });
    return this.tokens.revokeAll(userId, sessionId);
  }

  async loginWithOtp(phone: string, code: string, client: ClientInfo): Promise<LoginResult> {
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

  async loginWithGoogle(idToken: string, client: ClientInfo): Promise<LoginResult> {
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

  /** Second step of a login when 2-step verification is on. */
  async verifyTwoFactor(token: string, code: string, client: ClientInfo): Promise<AuthResult> {
    const c = await this.twoFactor.completeChallenge(token, code);
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: c.userId },
      include: userInclude,
    });
    return this.issueLogin(user, c.isNewUser, `${c.action}.2fa`, client);
  }

  async updateProfile(userId: string, body: ProfileUpdate): Promise<AuthUser> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const data: Prisma.UserUpdateInput = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.locale !== undefined) data.locale = body.locale;
    if (body.email !== undefined) {
      const email = body.email || null;
      if (!email && !user.phone)
        throw new BadRequestException('Add a mobile number before removing your email');
      if (email !== user.email) {
        data.email = email;
        data.emailVerifiedAt = null; // verified again in Step 26 (email links)
      }
    }
    const changed = Object.keys(data).filter((k) => k !== 'emailVerifiedAt');
    if (changed.length) {
      try {
        await this.prisma.$transaction(async (tx) => {
          await tx.user.update({ where: { id: userId }, data });
          await this.audit.record(
            {
              action: 'user.profile.update',
              entityType: 'user',
              entityId: userId,
              before: Object.fromEntries(changed.map((k) => [k, user[k as keyof typeof user]])),
              after: Object.fromEntries(changed.map((k) => [k, data[k as keyof typeof data]])),
            },
            tx,
          );
        });
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
          throw new ConflictException('This email is already used by another account');
        throw e;
      }
    }
    return this.me(userId);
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

  /** Asks for the authenticator code first when 2-step verification is on. */
  private async finishLogin(
    user: UserWithRoles,
    isNewUser: boolean,
    action: string,
    client: ClientInfo,
  ): Promise<LoginResult> {
    this.assertActive(user);
    if (user.totpEnabledAt)
      return this.twoFactor.createChallenge({ userId: user.id, isNewUser, action });
    return this.issueLogin(user, isNewUser, action, client);
  }

  private async issueLogin(
    user: UserWithRoles,
    isNewUser: boolean,
    action: string,
    client: ClientInfo,
  ): Promise<AuthResult> {
    this.assertActive(user);
    const otherDevices = await this.prisma.refreshToken.count({
      where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } },
    });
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
    // New-login alert (in-app now; SMS/WhatsApp copies arrive with Steps 26–27).
    if (otherDevices > 0)
      await this.prisma.notification.create({
        data: {
          userId: user.id,
          channel: 'in_app',
          event: 'auth.new_login',
          title: 'New login to your account',
          body: `New login from ${deviceName(client.userAgent)}. Not you? Log out other devices from Account → Security.`,
          data: {
            ip: client.ip?.slice(0, 45) ?? null,
            userAgent: client.userAgent?.slice(0, 255) ?? null,
          },
          status: 'done',
          sentAt: new Date(),
        },
      });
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
      twoFactorEnabled: Boolean(u.totpEnabledAt),
      hasPassword: Boolean(u.passwordHash),
    };
  }
}
