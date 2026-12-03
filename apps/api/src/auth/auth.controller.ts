import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  googleLoginSchema,
  otpRequestSchema,
  otpVerifySchema,
  refreshSchema,
  type OtpRequest,
  type OtpVerify,
} from '@nextzen/shared';
import type { Request } from 'express';
import { ZodPipe } from '../common/zod.pipe';
import { AuthService } from './auth.service';
import { CurrentUser, Public, RateLimit, type RequestUser } from '../access/decorators';
import { OtpService } from './otp.service';
import type { ClientInfo } from './token.service';

function client(req: Request): ClientInfo {
  return { ip: req.ip ?? req.socket.remoteAddress, userAgent: req.headers['user-agent'] };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly otp: OtpService,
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
}
