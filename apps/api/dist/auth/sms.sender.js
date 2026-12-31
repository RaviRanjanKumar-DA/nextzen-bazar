"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Msg91Sender = exports.MockSmsSender = exports.SMS_SENDER = void 0;
exports.makeSmsSender = makeSmsSender;
const common_1 = require("@nestjs/common");
exports.SMS_SENDER = Symbol('SMS_SENDER');
/** Development: logs the code instead of sending it (code is OTP_MOCK_CODE). */
let MockSmsSender = class MockSmsSender {
    log = new common_1.Logger('MockSms');
    /** Last code per phone — lets tests read it. */
    sent = new Map();
    async sendOtp(phone, code, channel) {
        this.sent.set(phone, code);
        this.log.log(`[mock ${channel}] OTP for ${phone.slice(0, 5)}*****${phone.slice(-2)}: ${code}`);
    }
};
exports.MockSmsSender = MockSmsSender;
exports.MockSmsSender = MockSmsSender = __decorate([
    (0, common_1.Injectable)()
], MockSmsSender);
/** MSG91 "SendOTP". The text is a DLT-approved template there that contains ##OTP##. */
class Msg91Sender {
    authKey;
    templateId;
    ttlSeconds;
    url;
    constructor(authKey, templateId, ttlSeconds, url = 'https://control.msg91.com/api/v5/otp') {
        this.authKey = authKey;
        this.templateId = templateId;
        this.ttlSeconds = ttlSeconds;
        this.url = url;
    }
    async sendOtp(phone, code) {
        const q = new URLSearchParams({
            template_id: this.templateId,
            mobile: phone.replace(/\D/g, ''),
            otp: code,
            otp_expiry: String(Math.ceil(this.ttlSeconds / 60)),
        });
        const res = await fetch(`${this.url}?${q}`, {
            method: 'POST',
            headers: { authkey: this.authKey, 'content-type': 'application/json' },
            signal: AbortSignal.timeout(10_000),
        }).catch((e) => {
            throw new Error(`MSG91 not reached: ${e.name}`);
        });
        // Errors come with status 200 too.
        const body = (await res.json().catch(() => ({})));
        if (!res.ok || body.type !== 'success')
            throw new Error(`MSG91 ${res.status}: ${body.message ?? 'no details'}`);
    }
}
exports.Msg91Sender = Msg91Sender;
function makeSmsSender(env) {
    if (env.SMS_PROVIDER === 'msg91')
        return new Msg91Sender(env.MSG91_AUTH_KEY, env.MSG91_OTP_TEMPLATE_ID, env.OTP_TTL_SECONDS);
    return new MockSmsSender(); // with `none` it is never called
}
//# sourceMappingURL=sms.sender.js.map