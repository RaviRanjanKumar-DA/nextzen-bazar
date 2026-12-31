"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.HttpExceptionFilter = void 0;
const common_1 = require("@nestjs/common");
/** The body parser's own error, thrown before any route runs. */
const isTooLarge = (e) => e instanceof Error && e.type === 'entity.too.large';
/**
 * Every error leaves the API in one shape:
 * { "error": { "status": 404, "code": "NOT_FOUND", "message": "...", "details"?: ..., "requestId": "..." } }
 * Unexpected errors are logged in full but never leak internals to the client.
 */
let HttpExceptionFilter = class HttpExceptionFilter {
    logger = new common_1.Logger('Exceptions');
    catch(exception, host) {
        const ctx = host.switchToHttp();
        const res = ctx.getResponse();
        const req = ctx.getRequest();
        if (isTooLarge(exception))
            exception = new common_1.PayloadTooLargeException('This file is too large');
        const status = exception instanceof common_1.HttpException ? exception.getStatus() : common_1.HttpStatus.INTERNAL_SERVER_ERROR;
        let message = 'Something went wrong. Please try again.';
        let details;
        if (exception instanceof common_1.HttpException) {
            const body = exception.getResponse();
            if (typeof body === 'string')
                message = body;
            else if (body && typeof body === 'object') {
                const b = body;
                if (Array.isArray(b.message)) {
                    message = 'Validation failed';
                    details = b.message;
                }
                else if (typeof b.message === 'string')
                    message = b.message;
                if (b.details !== undefined)
                    details = b.details;
            }
        }
        else {
            this.logger.error(exception instanceof Error ? exception.stack : String(exception));
        }
        res.status(status).json({
            error: {
                status,
                code: common_1.HttpStatus[status] ?? 'ERROR',
                message,
                ...(details !== undefined ? { details } : {}),
                requestId: req.id,
            },
        });
    }
};
exports.HttpExceptionFilter = HttpExceptionFilter;
exports.HttpExceptionFilter = HttpExceptionFilter = __decorate([
    (0, common_1.Catch)()
], HttpExceptionFilter);
//# sourceMappingURL=http-exception.filter.js.map