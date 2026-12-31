"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const nestjs_pino_1 = require("nestjs-pino");
const config_module_1 = require("./config/config.module");
const env_1 = require("./config/env");
const health_module_1 = require("./health/health.module");
const prisma_module_1 = require("./prisma/prisma.module");
const redis_module_1 = require("./redis/redis.module");
const auth_module_1 = require("./auth/auth.module");
const access_module_1 = require("./access/access.module");
const admin_module_1 = require("./admin/admin.module");
const settings_module_1 = require("./settings/settings.module");
const addresses_module_1 = require("./addresses/addresses.module");
const alerts_module_1 = require("./alerts/alerts.module");
const accounts_module_1 = require("./accounts/accounts.module");
const files_module_1 = require("./files/files.module");
const services_module_1 = require("./services/services.module");
const shop_module_1 = require("./shop/shop.module");
const whatsapp_module_1 = require("./whatsapp/whatsapp.module");
const directory_module_1 = require("./directory/directory.module");
const env = (0, env_1.loadEnv)();
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_module_1.ConfigModule,
            nestjs_pino_1.LoggerModule.forRoot({
                pinoHttp: {
                    level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
                    // Reuse an incoming X-Request-Id (from a proxy) or create one; echoed back in the response.
                    genReqId: (req, res) => {
                        const id = req.headers['x-request-id'] ?? (0, node_crypto_1.randomUUID)();
                        res.setHeader('X-Request-Id', id);
                        return id;
                    },
                    // Never log secrets.
                    redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
                    transport: env.NODE_ENV === 'development'
                        ? {
                            target: 'pino-pretty',
                            options: { singleLine: true, translateTime: 'SYS:HH:MM:ss' },
                        }
                        : undefined,
                },
            }),
            prisma_module_1.PrismaModule,
            redis_module_1.RedisModule,
            access_module_1.AccessModule,
            whatsapp_module_1.WhatsappModule,
            alerts_module_1.AlertsModule,
            health_module_1.HealthModule,
            auth_module_1.AuthModule,
            admin_module_1.AdminModule,
            settings_module_1.SettingsModule,
            addresses_module_1.AddressesModule,
            files_module_1.FilesModule,
            accounts_module_1.AccountsModule,
            shop_module_1.ShopModule,
            services_module_1.ServicesModule,
            directory_module_1.DirectoryModule,
        ],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map