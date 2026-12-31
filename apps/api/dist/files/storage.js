"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.S3Storage = exports.LocalStorage = exports.STORAGE = void 0;
exports.createStorage = createStorage;
const promises_1 = require("node:fs/promises");
const node_path_1 = require("node:path");
const aws4fetch_1 = require("aws4fetch");
exports.STORAGE = Symbol('STORAGE');
/** Files on this machine's disk: development, or a single server with a permanent disk. */
class LocalStorage {
    dir;
    bucket = 'local';
    constructor(dir) {
        this.dir = dir;
    }
    async put(key, data) {
        const file = (0, node_path_1.join)(this.dir, key);
        await (0, promises_1.mkdir)((0, node_path_1.dirname)(file), { recursive: true });
        await (0, promises_1.writeFile)(file, data);
    }
    async get(key) {
        return (0, promises_1.readFile)((0, node_path_1.join)(this.dir, key)).catch((e) => {
            if (e.code === 'ENOENT')
                return null;
            throw e;
        });
    }
}
exports.LocalStorage = LocalStorage;
/** Any S3-compatible storage (Cloudflare R2, AWS S3, SeaweedFS), path-style URLs. */
class S3Storage {
    endpoint;
    bucket;
    aws;
    constructor(endpoint, bucket, region, accessKeyId, secretAccessKey) {
        this.endpoint = endpoint;
        this.bucket = bucket;
        this.aws = new aws4fetch_1.AwsClient({ accessKeyId, secretAccessKey, region, service: 's3', retries: 2 });
    }
    url = (key) => `${this.endpoint.replace(/\/$/, '')}/${this.bucket}/${key}`;
    async put(key, data, mimeType) {
        const res = await this.aws.fetch(this.url(key), {
            method: 'PUT',
            body: new Uint8Array(data),
            headers: { 'content-type': mimeType },
            signal: AbortSignal.timeout(20_000),
        });
        if (!res.ok)
            throw new Error(`S3 upload failed: ${res.status} ${await res.text()}`);
    }
    async get(key) {
        const res = await this.aws.fetch(this.url(key), { signal: AbortSignal.timeout(20_000) });
        if (res.status === 404)
            return null;
        if (!res.ok)
            throw new Error(`S3 read failed: ${res.status}`);
        return Buffer.from(await res.arrayBuffer());
    }
}
exports.S3Storage = S3Storage;
function createStorage(env) {
    if (env.STORAGE_PROVIDER === 's3')
        return new S3Storage(env.S3_ENDPOINT, env.S3_BUCKET_PUBLIC, env.S3_REGION, env.S3_ACCESS_KEY, env.S3_SECRET_KEY);
    // Compiled to dist/files → monorepo root is four levels up.
    return new LocalStorage(env.UPLOAD_DIR || (0, node_path_1.resolve)(__dirname, '../../../../uploads'));
}
//# sourceMappingURL=storage.js.map