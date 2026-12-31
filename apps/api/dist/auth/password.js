"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hashPassword = hashPassword;
exports.verifyPassword = verifyPassword;
const node_crypto_1 = require("node:crypto");
/** scrypt (memory-hard) password hashing. Stored as "scrypt$N$r$p$salt$hash" (base64). */
const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;
const DUMMY = ['scrypt', N, R, P, 'AAAAAAAAAAAAAAAAAAAAAA==', 'AAAA'].join('$');
function derive(password, salt, opts) {
    return new Promise((resolve, reject) => (0, node_crypto_1.scrypt)(password.normalize('NFKC'), salt, KEYLEN, { ...opts, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? reject(e) : resolve(k))));
}
async function hashPassword(password) {
    const salt = (0, node_crypto_1.randomBytes)(16);
    const key = await derive(password, salt, { N, r: R, p: P });
    return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}
async function verifyPassword(password, stored) {
    // Same work when there is no hash, so timing doesn't reveal which accounts have one.
    const [algo, n, r, p, saltB64, keyB64] = (stored ?? DUMMY).split('$');
    if (algo !== 'scrypt' || !saltB64 || !keyB64)
        return false;
    const expected = Buffer.from(keyB64, 'base64');
    const key = await derive(password, Buffer.from(saltB64, 'base64'), {
        N: Number(n),
        r: Number(r),
        p: Number(p),
    });
    return stored !== null && key.length === expected.length && (0, node_crypto_1.timingSafeEqual)(key, expected);
}
//# sourceMappingURL=password.js.map