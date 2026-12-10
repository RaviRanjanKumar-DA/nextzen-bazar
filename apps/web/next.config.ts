import path from 'node:path';
import type { NextConfig } from 'next';

// One .env for the whole monorepo (apps/web is the cwd when run through pnpm).
const root = path.resolve(process.cwd(), '../..');
try {
  process.loadEnvFile(path.join(root, '.env'));
} catch {
  // no .env — defaults below
}

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: { root },
  env: {
    NEXT_PUBLIC_API_URL: process.env.API_URL ?? 'http://localhost:4050',
    // Public address of the website: canonical links, Open Graph, sitemap, robots.txt, JSON-LD.
    NEXT_PUBLIC_SITE_URL: process.env.WEB_URL ?? 'http://localhost:3050',
    // Shows the "test mode: use code 123456" hint and the mock Google button.
    NEXT_PUBLIC_AUTH_MOCK: String((process.env.SMS_PROVIDER ?? 'mock') === 'mock'),
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
        ],
      },
    ];
  },
};

export default config;
