import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleVerifier } from './google.verifier';
import { OtpService } from './otp.service';
import { TwoFactorService } from './two-factor.service';
import { makeSmsSender, SMS_SENDER } from './sms.sender';
import { ENV } from '../config/env';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    OtpService,
    GoogleVerifier,
    TwoFactorService,
    { provide: SMS_SENDER, inject: [ENV], useFactory: makeSmsSender },
  ],
  exports: [TwoFactorService, OtpService],
})
export class AuthModule {}
