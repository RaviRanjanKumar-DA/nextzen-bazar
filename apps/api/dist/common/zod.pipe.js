"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ZodPipe = void 0;
const common_1 = require("@nestjs/common");
/** Validates (and normalises) a request body with a shared zod schema: @Body(new ZodPipe(schema)). */
class ZodPipe {
    schema;
    constructor(schema) {
        this.schema = schema;
    }
    transform(value) {
        const result = this.schema.safeParse(value);
        if (!result.success) {
            throw new common_1.BadRequestException({
                message: 'Validation failed',
                details: result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
            });
        }
        return result.data;
    }
}
exports.ZodPipe = ZodPipe;
//# sourceMappingURL=zod.pipe.js.map