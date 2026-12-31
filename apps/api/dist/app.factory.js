"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const helmet_1 = __importDefault(require("helmet"));
const nestjs_pino_1 = require("nestjs-pino");
const client_ip_1 = require("./access/client-ip");
const request_context_1 = require("./access/request-context");
const app_module_1 = require("./app.module");
const http_exception_filter_1 = require("./common/http-exception.filter");
const env_1 = require("./config/env");
/** Builds the configured app (used by main.ts and by tests). */
async function createApp() {
    const env = (0, env_1.loadEnv)();
    const app = await core_1.NestFactory.create(app_module_1.AppModule, {
        bufferLogs: true,
        rawBody: true, // payment webhooks are signed over the exact bytes
    });
    app.set('trust proxy', env.TRUST_PROXY);
    app.useLogger(app.get(nestjs_pino_1.Logger));
    app.use((0, client_ip_1.clientIpMiddleware)(env.WEB_PROXY_SECRET));
    app.use(request_context_1.requestContextMiddleware); // first: request id + context for audit logs
    app.use((0, helmet_1.default)());
    app.useBodyParser('raw', { type: [...shared_1.IMAGE_TYPES], limit: shared_1.MAX_IMAGE_BYTES }); // photo uploads
    const extra = env.CORS_EXTRA_ORIGINS.split(',')
        .map((o) => o.trim())
        .filter(Boolean);
    app.enableCors({ origin: [env.WEB_URL, ...extra], credentials: true });
    app.enableVersioning({ type: common_1.VersioningType.URI, defaultVersion: '1' }); // → /v1/...
    app.useGlobalFilters(new http_exception_filter_1.HttpExceptionFilter());
    app.enableShutdownHooks();
    const doc = new swagger_1.DocumentBuilder()
        .setTitle(`${shared_1.APP_NAME} API`)
        .setDescription('REST API for web, mobile and partner apps. All routes are versioned (/v1).')
        .setVersion('1.0')
        .addBearerAuth()
        .build();
    swagger_1.SwaggerModule.setup('docs', app, swagger_1.SwaggerModule.createDocument(app, doc), {
        jsonDocumentUrl: 'docs-json',
    });
    return app;
}
//# sourceMappingURL=app.factory.js.map