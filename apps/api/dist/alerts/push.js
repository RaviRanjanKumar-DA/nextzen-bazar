"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.webPushSender = exports.PUSH_SENDER = void 0;
const web_push_1 = __importDefault(require("web-push"));
exports.PUSH_SENDER = Symbol('PUSH_SENDER');
/** Web Push needs no account: the browser makers deliver it for free. */
const webPushSender = (log, post = web_push_1.default.sendNotification) => async (to, m, vapid, subject) => {
    try {
        await post(to, JSON.stringify(m), {
            vapidDetails: { subject, ...vapid },
            TTL: 12 * 3600, // an old "new order" helps nobody
            urgency: 'high',
            timeout: 10_000,
        });
        return 'sent';
    }
    catch (e) {
        const code = e.statusCode;
        if (code === 404 || code === 410)
            return 'gone';
        log.warn(`push failed: ${code ?? e.message}`);
        return 'failed';
    }
};
exports.webPushSender = webPushSender;
//# sourceMappingURL=push.js.map