import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { ConfigModule } from './config/config.module';
import { loadEnv } from './config/env';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { AuthModule } from './auth/auth.module';
import { AccessModule } from './access/access.module';
import { AdminModule } from './admin/admin.module';
import { SettingsModule } from './settings/settings.module';
import { AddressesModule } from './addresses/addresses.module';
import { AlertsModule } from './alerts/alerts.module';
import { AccountsModule } from './accounts/accounts.module';
import { FilesModule } from './files/files.module';
import { ServicesModule } from './services/services.module';
import { ShopModule } from './shop/shop.module';
import { WhatsappModule } from './whatsapp/whatsapp.module';
import { DirectoryModule } from './directory/directory.module';

const env = loadEnv();

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRoot({
      pinoHttp: {
        level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
        // Reuse an incoming X-Request-Id (from a proxy) or create one; echoed back in the response.
        genReqId: (req, res) => {
          const id = (req.headers['x-request-id'] as string | undefined) ?? randomUUID();
          res.setHeader('X-Request-Id', id);
          return id;
        },
        // Never log secrets.
        redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
        transport:
          env.NODE_ENV === 'development'
            ? {
                target: 'pino-pretty',
                options: { singleLine: true, translateTime: 'SYS:HH:MM:ss' },
              }
            : undefined,
      },
    }),
    PrismaModule,
    RedisModule,
    AccessModule,
    WhatsappModule,
    AlertsModule,
    HealthModule,
    AuthModule,
    AdminModule,
    SettingsModule,
    AddressesModule,
    FilesModule,
    AccountsModule,
    ShopModule,
    ServicesModule,
    DirectoryModule,
  ],
})
export class AppModule {}
