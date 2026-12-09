import type {NextConfig} from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  // Allow access to remote image placeholder.
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**', // This allows any path under the hostname
      },
    ],
  },
  output: 'standalone',
  transpilePackages: ['motion'],
  // Match revalidate (900s / 15m) so Next.js ISR never appends a 1-year stale-while-revalidate window.
  expireTime: 900,
  experimental: {
    staleTimes: {
      dynamic: 0,
      static: 0,
    },
  },
  async headers() {
    const rscNoStoreHeaders = [
      { key: 'Cache-Control', value: 'private, no-cache, no-store, max-age=0' },
      { key: 'CDN-Cache-Control', value: 'no-store' },
    ];

    return [
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'CDN-Cache-Control', value: 'no-store' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/manifest.webmanifest',
        headers: [
          { key: 'Content-Type', value: 'application/manifest+json; charset=utf-8' },
          { key: 'Cache-Control', value: 'public, max-age=0, s-maxage=900, must-revalidate' },
          { key: 'CDN-Cache-Control', value: 'public, max-age=900, must-revalidate' },
        ],
      },
      {
        source: '/:medium(en|hi)/(progress|profile|saved)',
        headers: [
          { key: 'Cache-Control', value: 'private, no-cache, no-store, max-age=0' },
          { key: 'CDN-Cache-Control', value: 'no-store' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      // Split RSC / Client-Router wire payloads: NEVER cache at CDN edge
      {
        source: '/:medium(en|hi)/:path*',
        has: [{ type: 'header', key: 'rsc', value: '1' }],
        headers: rscNoStoreHeaders,
      },
      {
        source: '/:medium(en|hi)',
        has: [{ type: 'header', key: 'rsc', value: '1' }],
        headers: rscNoStoreHeaders,
      },
      {
        source: '/:medium(en|hi)/:path*',
        has: [{ type: 'query', key: '_rsc' }],
        headers: rscNoStoreHeaders,
      },
      {
        source: '/:medium(en|hi)',
        has: [{ type: 'query', key: '_rsc' }],
        headers: rscNoStoreHeaders,
      },
      // Canonical public HTML documents: 0s browser cache, exact 15-min (900s) CDN freshness
      {
        source: '/:medium(en|hi)',
        missing: [
          { type: 'header', key: 'rsc' },
          { type: 'header', key: 'next-router-prefetch' },
          { type: 'header', key: 'next-router-segment-prefetch' },
          { type: 'query', key: '_rsc' },
        ],
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, s-maxage=900, must-revalidate' },
          { key: 'CDN-Cache-Control', value: 'public, max-age=900, must-revalidate' },
        ],
      },
      {
        source: '/:medium(en|hi)/:path((?!progress$|profile$|saved$).*)',
        missing: [
          { type: 'header', key: 'rsc' },
          { type: 'header', key: 'next-router-prefetch' },
          { type: 'header', key: 'next-router-segment-prefetch' },
          { type: 'query', key: '_rsc' },
        ],
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, s-maxage=900, must-revalidate' },
          { key: 'CDN-Cache-Control', value: 'public, max-age=900, must-revalidate' },
        ],
      },
    ];
  },
  webpack: (config, {dev}) => {
    // HMR is disabled in AI Studio via DISABLE_HMR env var.
    // Do not modify—file watching is disabled to prevent flickering during agent edits.
    if (dev && process.env.DISABLE_HMR === 'true') {
      config.watchOptions = {
        ignored: /.*/,
      };
    }
    return config;
  },
};

export default nextConfig;
