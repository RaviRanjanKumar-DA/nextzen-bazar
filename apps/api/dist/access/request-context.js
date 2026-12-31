"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requestContext = void 0;
exports.currentContext = currentContext;
exports.requestContextMiddleware = requestContextMiddleware;
const node_async_hooks_1 = require("node:async_hooks");
const node_crypto_1 = require("node:crypto");
/** Per-request context (request id, ip, user) available anywhere — used by the audit log. */
exports.requestContext = new node_async_hooks_1.AsyncLocalStorage();
function currentContext() {
    return exports.requestContext.getStore();
}
/** First middleware: fixes the request id (reused by the logger) and opens the context. */
function requestContextMiddleware(req, res, next) {
    const incoming = req.headers['x-request-id'];
    const requestId = typeof incoming === 'string' && /^[\w-]{1,64}$/.test(incoming) ? incoming : (0, node_crypto_1.randomUUID)();
    req.headers['x-request-id'] = requestId;
    exports.requestContext.run({ requestId, ip: req.ip ?? req.socket.remoteAddress }, () => next());
}
//# sourceMappingURL=request-context.js.map