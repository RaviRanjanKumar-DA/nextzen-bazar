"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("reflect-metadata");
const common_1 = require("@nestjs/common");
const app_factory_1 = require("./app.factory");
const env_1 = require("./config/env");
async function bootstrap() {
    const env = (0, env_1.loadEnv)();
    const app = await (0, app_factory_1.createApp)();
    await app.listen(env.API_PORT);
    const log = new common_1.Logger('Bootstrap');
    log.log(`API on http://localhost:${env.API_PORT}/v1 · docs http://localhost:${env.API_PORT}/docs`);
}
bootstrap().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
});
//# sourceMappingURL=main.js.map