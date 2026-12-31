"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isWebServer = void 0;
exports.clientIpMiddleware = clientIpMiddleware;
const node_crypto_1 = require("node:crypto");
const node_net_1 = require("node:net");
const hash = (s) => (0, node_crypto_1.createHash)('sha256').update(s).digest();
const webServer = new WeakSet();
/** The website's server asking for itself (a page for everybody), not for one visitor. */
const isWebServer = (req) => webServer.has(req);
exports.isWebServer = isWebServer;
/**
 * Logins and pages come from the website's server, so without help every visitor would share its
 * address and its limits. It proves who it is with a secret and says who the visitor is.
 */
function clientIpMiddleware(secret) {
    const want = hash(secret);
    return (req, _res, next) => {
        const got = req.headers['x-web-secret'];
        const ip = req.headers['x-visitor-ip'];
        delete req.headers['x-web-secret']; // never in a log
        if (secret && typeof got === 'string' && (0, node_crypto_1.timingSafeEqual)(hash(got), want)) {
            if (typeof ip === 'string' && (0, node_net_1.isIP)(ip))
                Object.defineProperty(req, 'ip', { value: ip, configurable: true });
            else
                webServer.add(req);
        }
        next();
    };
}
//# sourceMappingURL=client-ip.js.map