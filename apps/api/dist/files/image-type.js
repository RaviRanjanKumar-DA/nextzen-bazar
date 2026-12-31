"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sniffImage = sniffImage;
/** Real type from the first bytes: the name and Content-Type a browser sends can lie. */
function sniffImage(b) {
    if (b.length < 12)
        return null;
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
        return 'image/jpeg';
    if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
        return 'image/png';
    if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP')
        return 'image/webp';
    return null;
}
//# sourceMappingURL=image-type.js.map