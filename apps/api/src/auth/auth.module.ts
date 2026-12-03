import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleVerifier } from './google.verifier';
import { JwtAuthGuard } from './jwt.guard';
import { OtpService } from './otp.service';
import { MockSmsSender, SMS_SENDER } from './sms.sender';
import { TokenService } from './token.service';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    OtpService,
    TokenService,
    GoogleVerifier,
    JwtAuthGuard,
    // Real SMS/WhatsApp adapters are selected by SMS_PROVIDER in Step 26.
    { provide: SMS_SENDER, useClass: MockSmsSender },
  ],
  exports: [TokenService, JwtAuthGuard],
})
export class AuthModule {}
