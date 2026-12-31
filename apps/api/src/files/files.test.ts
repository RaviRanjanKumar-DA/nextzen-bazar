import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { sniffImage } from './image-type';
import { S3Storage } from './storage';

test('sniffImage trusts the bytes, not the name', () => {
  assert.equal(sniffImage(Buffer.from('<svg onload=alert(1)></svg>')), null);
  assert.equal(
    sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0])),
    'image/jpeg',
  );
  assert.equal(sniffImage(Buffer.from('RIFF....WEBPVP8 ')), 'image/webp');
});

test('S3Storage: signed path-style PUT and GET, missing file is null', async () => {
  const files = new Map<string, Buffer>();
  const server = createServer((req, res) => {
    assert.match(
      req.headers.authorization ?? '',
      /^AWS4-HMAC-SHA256 Credential=key\/\d{8}\/ap-south-1\/s3\//,
    );
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      if (req.method === 'PUT') files.set(req.url!, Buffer.concat(chunks));
      const f = files.get(req.url!);
      res.statusCode = f ? 200 : 404;
      res.end(req.method === 'GET' ? f : undefined);
    });
  });
  await new Promise<void>((r) => server.listen(0, r));
  try {
    const s = new S3Storage(
      `http://localhost:${(server.address() as AddressInfo).port}/`,
      'photos',
      'ap-south-1',
      'key',
      'secret',
    );
    await s.put('products/a.png', Buffer.from('hello'), 'image/png');
    assert.deepEqual([...files.keys()], ['/photos/products/a.png']);
    assert.equal((await s.get('products/a.png'))?.toString(), 'hello');
    assert.equal(await s.get('products/none.png'), null);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
