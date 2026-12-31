import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { AwsClient } from 'aws4fetch';
import type { Env } from '../config/env';

export const STORAGE = Symbol('STORAGE');

/** Where uploaded files live. Keys are made by us, never taken from the user. */
export interface Storage {
  readonly bucket: string;
  put(key: string, data: Buffer, mimeType: string): Promise<void>;
  /** null when the file does not exist */
  get(key: string): Promise<Buffer | null>;
}

/** Files on this machine's disk: development, or a single server with a permanent disk. */
export class LocalStorage implements Storage {
  readonly bucket = 'local';
  constructor(private readonly dir: string) {}

  async put(key: string, data: Buffer): Promise<void> {
    const file = join(this.dir, key);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, data);
  }

  async get(key: string): Promise<Buffer | null> {
    return readFile(join(this.dir, key)).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return null;
      throw e;
    });
  }
}

/** Any S3-compatible storage (Cloudflare R2, AWS S3, SeaweedFS), path-style URLs. */
export class S3Storage implements Storage {
  private readonly aws: AwsClient;
  constructor(
    private readonly endpoint: string,
    readonly bucket: string,
    region: string,
    accessKeyId: string,
    secretAccessKey: string,
  ) {
    this.aws = new AwsClient({ accessKeyId, secretAccessKey, region, service: 's3', retries: 2 });
  }

  private url = (key: string) => `${this.endpoint.replace(/\/$/, '')}/${this.bucket}/${key}`;

  async put(key: string, data: Buffer, mimeType: string): Promise<void> {
    const res = await this.aws.fetch(this.url(key), {
      method: 'PUT',
      body: new Uint8Array(data),
      headers: { 'content-type': mimeType },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`S3 upload failed: ${res.status} ${await res.text()}`);
  }

  async get(key: string): Promise<Buffer | null> {
    const res = await this.aws.fetch(this.url(key), { signal: AbortSignal.timeout(20_000) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`S3 read failed: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }
}

export function createStorage(env: Env): Storage {
  if (env.STORAGE_PROVIDER === 's3')
    return new S3Storage(
      env.S3_ENDPOINT,
      env.S3_BUCKET_PUBLIC,
      env.S3_REGION,
      env.S3_ACCESS_KEY,
      env.S3_SECRET_KEY,
    );
  // Compiled to dist/files → monorepo root is four levels up.
  return new LocalStorage(env.UPLOAD_DIR || resolve(__dirname, '../../../../uploads'));
}
