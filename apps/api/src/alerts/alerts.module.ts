import { Global, Logger, Module } from '@nestjs/common';
import { AlertsController } from './alerts.controller';
import { AlertsService } from './alerts.service';
import { PUSH_SENDER, webPushSender } from './push';

/** Global: orders, bookings, shops and workers all tell people things. */
@Global()
@Module({
  controllers: [AlertsController],
  providers: [
    AlertsService,
    { provide: PUSH_SENDER, useFactory: () => webPushSender(new Logger('Push')) },
  ],
  exports: [AlertsService],
})
export class AlertsModule {}
