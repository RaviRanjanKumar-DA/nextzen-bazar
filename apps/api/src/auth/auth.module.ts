import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleVerifier } from './google.verifier';
import { OtpService } from './otp.service';
import { MockSmsSender, SMS_SENDER } from './sms.sender';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    OtpService,
    GoogleVerifier,
    // Real SMS/WhatsApp adapters are selected by SMS_PROVIDER in Step 26.
    { provide: SMS_SENDER, useClass: MockSmsSender },
  ],
})
export class AuthModule {}
