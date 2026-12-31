"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.last4 = void 0;
exports.encryptSecret = encryptSecret;
exports.decryptSecret = decryptSecret;
const node_crypto_1 = require("node:crypto");
/**
 * AES-256-GCM for secrets stored in the database (AI keys, payment keys…).
 * Format: "v1:<iv>:<tag>:<ciphertext>" (base64). The tag makes tampering detectable.
 */
function encryptSecret(plain, keyB64) {
    const key = Buffer.from(keyB64, 'base64');
    const iv = (0, node_crypto_1.randomBytes)(12);
    const cipher = (0, node_crypto_1.createCipheriv)('aes-256-gcm', key, iv);
    const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return ['v1', iv, cipher.getAuthTag(), ct]
        .map((x) => (typeof x === 'string' ? x : x.toString('base64')))
        .join(':');
}
function decryptSecret(stored, keyB64) {
    const [v, iv, tag, ct] = stored.split(':');
    if (v !== 'v1' || !iv || !tag || !ct)
        throw new Error('Unknown secret format');
    const decipher = (0, node_crypto_1.createDecipheriv)('aes-256-gcm', Buffer.from(keyB64, 'base64'), Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(ct, 'base64')), decipher.final()]).toString('utf8');
}
/** "sk-ant-…WXYZ" → "WXYZ" */
const last4 = (s) => s.slice(-4);
exports.last4 = last4;
//# sourceMappingURL=crypto.js.map