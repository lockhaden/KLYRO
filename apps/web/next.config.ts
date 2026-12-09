import path from 'node:path';
import { readFileSync } from 'node:fs';
import type { NextConfig } from 'next';

// Read at build time: rewrites are baked into the build. The Docker image
// is built with API_URL=http://api:4000 (the API service in compose).
const API_URL = process.env.API_URL ?? 'http://localhost:4000';

/** Release version from the root package.json, shown in the footer. */
const { version } = JSON.parse(
  readFileSync(path.join(import.meta.dirname, '../../package.json'), 'utf8'),
) as { version: string };

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_APP_VERSION: `v${version}` },
  reactStrictMode: true,
  // Self-contained server for the Docker image (see Dockerfile).
  output: 'standalone',
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
  transpilePackages: ['@tacticians-arena/ui'],
  // The browser talks to /api/v1 on this origin, so the session cookie stays
  // first-party and no CORS is needed.
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${API_URL}/v1/:path*` }];
  },
};

export default nextConfig;
