/** For next.config.ts. */
import { safeOrigin } from '@lampion-cms/core';
import type { NextConfig } from 'next';

/**
 * Lets your admin, and no other website, show this website inside itself. The admin needs that
 * for the preview. For others it stops clickjacking: your website hidden inside theirs.
 */
export function withLampion({ admin }: { admin: string }, config: NextConfig = {}): NextConfig {
  const origin = safeOrigin(admin);
  // One number for all parts of this build. Next.js writes it into the website itself, through `env`,
  // so it stays the same when that runs. See `thisBuild` in index.tsx.
  process.env.LAMPION_BUILD ??= String(Date.now());
  return {
    ...config,
    env: { ...config.env, LAMPION_BUILD: process.env.LAMPION_BUILD },
    async headers() {
      return [
        {
          source: '/:path*',
          headers: [
            { key: 'Content-Security-Policy', value: `frame-ancestors 'self' ${origin}` },
            { key: 'X-Content-Type-Options', value: 'nosniff' },
            { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          ],
        },
        // Yours come last, so they win when you set the same one.
        ...((await config.headers?.()) ?? []),
      ];
    },
  };
}
