import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  googleLoginSchema,
  logoutAllSchema,
  otpRequestSchema,
  otpVerifySchema,
  passwordChangeSchema,
  passwordLoginSchema,
  profileUpdateSchema,
  refreshSchema,
  twoFactorCodeSchema,
  twoFactorVerifySchema,
  type OtpRequest,
  type OtpVerify,
  type PasswordChange,
  type PasswordLogin,
  type ProfileUpdate,
} from '@nextzen/shared';
import type { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { ZodPipe } from '../common/zod.pipe';
import { AuthService } from './auth.service';
import { CurrentUser, Public, RateLimit, type RequestUser } from '../access/decorators';
import { OtpService } from './otp.service';
import { TokenService, type ClientInfo } from './token.service';
import { TwoFactorService } from './two-factor.service';

function client(req: Request): ClientInfo {
  return { ip: req.ip ?? req.socket.remoteAddress, userAgent: req.headers['user-agent'] };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly otp: OtpService,
    private readonly tokens: TokenService,
    private readonly twoFactor: TwoFactorService,
    private readonly audit: AuditService,
  ) {}

  @Post('otp/request')
  @HttpCode(200)
  @Public()
  @RateLimit({ limit: 20, windowSec: 60 })
  @ApiOperation({ summary: 'Send a login code to a mobile number (SMS or WhatsApp)' })
  @ApiBody({ schema: { example: { phone: '9876543210', channel: 'sms' } } })
  async requestOtp(@Body(new ZodPipe(otpRequestSchema)) body: OtpRequest, @Req() req: Request) {
    const r = await this.otp.request(body.phone, body.channel, client(req).ip ?? 'unknown');
    return { sent: true, phone: body.phone, ...r };
  }

  @Post('otp/verify')
  @HttpCode(200)
  @Public()
  @RateLimit({ limit: 20, windowSec: 60 })
  @ApiOperation({ summary: 'Log in (or sign up) with the code. Returns tokens + user.' })
  @ApiBody({ schema: { example: { phone: '9876543210', code: '123456' } } })
  verifyOtp(@Body(new ZodPipe(otpVerifySchema)) body: OtpVerify, @Req() req: Request) {
    return this.auth.loginWithOtp(body.phone, body.code, client(req));
  }

  @Post('password')
  @HttpCode(200)
  @Public()
  @RateLimit({ limit: 10, windowSec: 60 })
  @ApiOperation({ summary: 'Staff login with mobile number + password' })
  @ApiBody({ schema: { example: { phone: '9876543210', password: '••••••••' } } })
  loginWithPassword(@Body(new ZodPipe(passwordLoginSchema)) b: PasswordLogin, @Req() req: Request) {
    return this.auth.loginWithPassword(b.phone, b.password, client(req));
  }

  @Post('password/change')
  @HttpCode(200)
  @ApiBearerAuth()
  @RateLimit({ limit: 10, windowSec: 60 })
  @ApiOperation({ summary: 'Set or change your password (staff); logs out other devices' })
  async changePassword(
    @CurrentUser() user: RequestUser,
    @Body(new ZodPipe(passwordChangeSchema)) b: PasswordChange,
  ) {
    const ended = await this.auth.changePassword(user.id, user.sessionId, b);
    return { ok: true, endedOtherDevices: ended };
  }

  @Post('google')
  @HttpCode(200)
  @Public()
  @RateLimit({ limit: 20, windowSec: 60 })
  @ApiOperation({ summary: 'Log in with a Google ID token' })
  @ApiBody({ schema: { example: { idToken: 'mock:you@example.com:Your Name' } } })
  google(@Body(new ZodPipe(googleLoginSchema)) body: { idToken: string }, @Req() req: Request) {
    return this.auth.loginWithGoogle(body.idToken, client(req));
  }

  @Post('refresh')
  @HttpCode(200)
  @Public()
  @RateLimit({ limit: 20, windowSec: 60 })
  @ApiOperation({ summary: 'Swap a refresh token for a new token pair (rotation)' })
  @ApiBody({ schema: { example: { refreshToken: '…' } } })
  refresh(@Body(new ZodPipe(refreshSchema)) body: { refreshToken: string }, @Req() req: Request) {
    return this.auth.refresh(body.refreshToken, client(req));
  }

  @Post('logout')
  @HttpCode(200)
  @Public()
  @RateLimit({ limit: 20, windowSec: 60 })
  @ApiOperation({ summary: 'Log out this device (revokes its refresh tokens)' })
  @ApiBody({ schema: { example: { refreshToken: '…' } } })
  async logout(@Body(new ZodPipe(refreshSchema)) body: { refreshToken: string }) {
    await this.auth.logout(body.refreshToken);
    return { ok: true };
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Current user with roles and permissions' })
  async me(@CurrentUser() user: RequestUser) {
    return { ...(await this.auth.me(user.id)), permissions: user.permissions };
  }

  @Patch('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Edit your name, email or language' })
  @ApiBody({ schema: { example: { name: 'Ravi Kumar', email: 'ravi@example.com', locale: 'hi' } } })
  async updateMe(
    @CurrentUser() user: RequestUser,
    @Body(new ZodPipe(profileUpdateSchema)) body: ProfileUpdate,
  ) {
    return { ...(await this.auth.updateProfile(user.id, body)), permissions: user.permissions };
  }

  // ─── 2-step verification ───

  @Post('2fa/verify')
  @HttpCode(200)
  @Public()
  @RateLimit({ limit: 10, windowSec: 60 })
  @ApiOperation({
    summary: 'Finish a login with the 6-digit authenticator code (or a recovery code)',
  })
  @ApiBody({ schema: { example: { challengeToken: '…', code: '123456' } } })
  verifyTwoFactor(
    @Body(new ZodPipe(twoFactorVerifySchema)) b: { challengeToken: string; code: string },
    @Req() req: Request,
  ) {
    return this.auth.verifyTwoFactor(b.challengeToken, b.code, client(req));
  }

  @Post('2fa/setup')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Start 2-step setup: returns the secret and QR link (valid 10 min)' })
  setupTwoFactor(@CurrentUser() user: RequestUser) {
    return this.twoFactor.setup(user.id);
  }

  @Post('2fa/enable')
  @HttpCode(200)
  @ApiBearerAuth()
  @RateLimit({ limit: 10, windowSec: 60 })
  @ApiOperation({ summary: 'Confirm with the first code; returns 8 one-time recovery codes' })
  enableTwoFactor(
    @CurrentUser() user: RequestUser,
    @Body(new ZodPipe(twoFactorCodeSchema)) b: { code: string },
  ) {
    return this.twoFactor.enable(user.id, b.code);
  }

  @Post('2fa/disable')
  @HttpCode(200)
  @ApiBearerAuth()
  @RateLimit({ limit: 10, windowSec: 60 })
  @ApiOperation({ summary: 'Turn 2-step off (needs a current code or a recovery code)' })
  async disableTwoFactor(
    @CurrentUser() user: RequestUser,
    @Body(new ZodPipe(twoFactorCodeSchema)) b: { code: string },
  ) {
    await this.twoFactor.disable(user.id, b.code);
    return { ok: true };
  }

  // ─── logged-in devices ───

  @Get('sessions')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Devices where you are logged in' })
  sessions(@CurrentUser() user: RequestUser) {
    return this.tokens.sessions(user.id, user.sessionId);
  }

  @Delete('sessions/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Log out one device' })
  async endSession(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    if (!(await this.tokens.revokeSession(user.id, id)))
      throw new NotFoundException('This device is already logged out');
    await this.audit.record({ action: 'auth.session.revoke', entityType: 'session', entityId: id });
    return { ok: true };
  }

  @Post('sessions/logout-all')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Log out everywhere (keepCurrent: stay logged in on this device)' })
  @ApiBody({ schema: { example: { keepCurrent: true } } })
  async endAllSessions(
    @CurrentUser() user: RequestUser,
    @Body(new ZodPipe(logoutAllSchema)) b: { keepCurrent: boolean },
  ) {
    const ended = await this.tokens.revokeAll(user.id, b.keepCurrent ? user.sessionId : undefined);
    await this.audit.record({
      action: 'auth.session.revoke_all',
      entityType: 'user',
      entityId: user.id,
      after: { ended, keepCurrent: b.keepCurrent },
    });
    return { ended };
  }
}
