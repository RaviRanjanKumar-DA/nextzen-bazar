"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.normaliseRecovery = exports.currentStep = void 0;
exports.base32Encode = base32Encode;
exports.base32Decode = base32Decode;
exports.newTotpSecret = newTotpSecret;
exports.totpAt = totpAt;
exports.verifyTotp = verifyTotp;
exports.otpauthUrl = otpauthUrl;
exports.newRecoveryCodes = newRecoveryCodes;
const node_crypto_1 = require("node:crypto");
/** RFC 6238 time-based codes (Google Authenticator, Microsoft Authenticator, Authy…). */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SEC = 30;
const DIGITS = 6;
function base32Encode(buf) {
    let bits = 0;
    let value = 0;
    let out = '';
    for (const byte of buf) {
        value = (value << 8) | byte;
        bits += 8;
        while (bits >= 5) {
            out += ALPHABET[(value >>> (bits - 5)) & 31];
            bits -= 5;
        }
    }
    if (bits > 0)
        out += ALPHABET[(value << (5 - bits)) & 31];
    return out;
}
function base32Decode(s) {
    const clean = s.toUpperCase().replace(/[\s=-]/g, '');
    let bits = 0;
    let value = 0;
    const out = [];
    for (const ch of clean) {
        const i = ALPHABET.indexOf(ch);
        if (i < 0)
            throw new Error('invalid base32');
        value = (value << 5) | i;
        bits += 5;
        if (bits >= 8) {
            out.push((value >>> (bits - 8)) & 255);
            bits -= 8;
        }
    }
    return Buffer.from(out);
}
/** 160-bit secret, base32 (what the user types into the app if they can't scan). */
function newTotpSecret() {
    return base32Encode((0, node_crypto_1.randomBytes)(20));
}
function totpAt(secret, step) {
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(step));
    const h = (0, node_crypto_1.createHmac)('sha1', base32Decode(secret)).update(counter).digest();
    const offset = h[h.length - 1] & 15;
    const bin = (h.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS;
    return String(bin).padStart(DIGITS, '0');
}
const currentStep = (now = Date.now()) => Math.floor(now / 1000 / STEP_SEC);
exports.currentStep = currentStep;
/** Returns the matching time step (±1 step for clock drift), or null. */
function verifyTotp(secret, code, now = Date.now()) {
    if (!/^\d{6}$/.test(code))
        return null;
    const step = (0, exports.currentStep)(now);
    for (const s of [step, step - 1, step + 1]) {
        const expected = Buffer.from(totpAt(secret, s));
        if ((0, node_crypto_1.timingSafeEqual)(expected, Buffer.from(code)))
            return s;
    }
    return null;
}
function otpauthUrl(secret, account, issuer) {
    const label = encodeURIComponent(`${issuer}:${account}`);
    const q = new URLSearchParams({ secret, issuer, algorithm: 'SHA1', digits: '6', period: '30' });
    return `otpauth://totp/${label}?${q.toString()}`;
}
/** 8 one-time recovery codes like "7K2M-QX9P" (no 0/O/1/I to avoid mix-ups). */
function newRecoveryCodes(n = 8) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from({ length: n }, () => {
        const b = (0, node_crypto_1.randomBytes)(8);
        const c = [...b].map((x) => chars[x % chars.length]).join('');
        return `${c.slice(0, 4)}-${c.slice(4)}`;
    });
}
const normaliseRecovery = (code) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');
exports.normaliseRecovery = normaliseRecovery;
//# sourceMappingURL=totp.js.map