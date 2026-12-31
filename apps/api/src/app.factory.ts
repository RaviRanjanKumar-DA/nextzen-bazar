import { INestApplication, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { APP_NAME, IMAGE_TYPES, MAX_IMAGE_BYTES } from '@nextzen/shared';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { clientIpMiddleware } from './access/client-ip';
import { requestContextMiddleware } from './access/request-context';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { loadEnv } from './config/env';

/** Builds the configured app (used by main.ts and by tests). */
export async function createApp(): Promise<INestApplication> {
  const env = loadEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    rawBody: true, // payment webhooks are signed over the exact bytes
  });
  app.set('trust proxy', env.TRUST_PROXY);

  app.useLogger(app.get(Logger));
  app.use(clientIpMiddleware(env.WEB_PROXY_SECRET));
  app.use(requestContextMiddleware); // first: request id + context for audit logs
  app.use(helmet());
  app.useBodyParser('raw', { type: [...IMAGE_TYPES], limit: MAX_IMAGE_BYTES }); // photo uploads
  const extra = env.CORS_EXTRA_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({ origin: [env.WEB_URL, ...extra], credentials: true });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' }); // → /v1/...
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableShutdownHooks();

  const doc = new DocumentBuilder()
    .setTitle(`${APP_NAME} API`)
    .setDescription('REST API for web, mobile and partner apps. All routes are versioned (/v1).')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, doc), {
    jsonDocumentUrl: 'docs-json',
  });

  return app;
}
