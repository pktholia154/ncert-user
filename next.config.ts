import type { NextConfig } from 'next';

const PUBLIC_HTML_CACHE_HEADERS = [
  {
    key: 'Cache-Control',
    value: 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600, stale-if-error=86400, must-revalidate',
  },
  {
    key: 'CDN-Cache-Control',
    value: 'public, max-age=300, stale-while-revalidate=3600, stale-if-error=86400',
  },
];

const RSC_NO_STORE_HEADERS = [
  { key: 'Cache-Control', value: 'private, no-cache, no-store, max-age=0' },
  { key: 'CDN-Cache-Control', value: 'no-store' },
];

const PRIVATE_ROUTE_HEADERS = [
  { key: 'Cache-Control', value: 'private, no-cache, no-store, max-age=0' },
  { key: 'CDN-Cache-Control', value: 'no-store' },
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
];

const NON_DEFAULT_MEDIUM_MATCHER = 'hi|ta|te|kn|ml|mr|gu|bn|pa|ur|or|as';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
    ],
  },
  output: 'standalone',
  transpilePackages: ['motion'],
  // Match 1-hour CDN s-maxage / ISR revalidation window
  expireTime: 3600,
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts', 'motion'],
    staleTimes: {
      dynamic: 0,
      static: 0,
    },
    staticGenerationRetryCount: 3,
    staticGenerationMaxConcurrency: 4,
    staticGenerationMinPagesPerWorker: 25,
  },
  async headers() {
    const htmlMissingChecks = [
      { type: 'header' as const, key: 'rsc' },
      { type: 'header' as const, key: 'next-router-prefetch' },
      { type: 'header' as const, key: 'next-router-segment-prefetch' },
      { type: 'query' as const, key: '_rsc' },
    ];

    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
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
          { key: 'Cache-Control', value: 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400' },
          { key: 'CDN-Cache-Control', value: 'public, max-age=3600, stale-while-revalidate=86400' },
        ],
      },
      // Private student routes (root & regional mediums)
      {
        source: '/(progress|profile|saved)',
        headers: PRIVATE_ROUTE_HEADERS,
      },
      {
        source: `/:medium(${NON_DEFAULT_MEDIUM_MATCHER})/(progress|profile|saved)`,
        headers: PRIVATE_ROUTE_HEADERS,
      },
      // Split RSC / Client-Router wire payloads: NEVER cache at CDN edge
      {
        source: '/',
        has: [{ type: 'header', key: 'rsc', value: '1' }],
        headers: RSC_NO_STORE_HEADERS,
      },
      {
        source: '/',
        has: [{ type: 'query', key: '_rsc' }],
        headers: RSC_NO_STORE_HEADERS,
      },
      {
        source: '/:path*',
        has: [{ type: 'header', key: 'rsc', value: '1' }],
        headers: RSC_NO_STORE_HEADERS,
      },
      {
        source: '/:path*',
        has: [{ type: 'query', key: '_rsc' }],
        headers: RSC_NO_STORE_HEADERS,
      },
      // Canonical public HTML documents: 1-hour edge cache + 24-hour SWR
      {
        source: '/',
        missing: htmlMissingChecks,
        headers: PUBLIC_HTML_CACHE_HEADERS,
      },
      {
        source: '/explore',
        missing: htmlMissingChecks,
        headers: PUBLIC_HTML_CACHE_HEADERS,
      },
      {
        source: '/class-:grade/:path*',
        missing: htmlMissingChecks,
        headers: PUBLIC_HTML_CACHE_HEADERS,
      },
      {
        source: '/class-:grade',
        missing: htmlMissingChecks,
        headers: PUBLIC_HTML_CACHE_HEADERS,
      },
      {
        source: `/:medium(${NON_DEFAULT_MEDIUM_MATCHER})`,
        missing: htmlMissingChecks,
        headers: PUBLIC_HTML_CACHE_HEADERS,
      },
      {
        source: `/:medium(${NON_DEFAULT_MEDIUM_MATCHER})/:path((?!progress$|profile$|saved$).*)`,
        missing: htmlMissingChecks,
        headers: PUBLIC_HTML_CACHE_HEADERS,
      },
    ];
  },
  webpack: (config, { dev }) => {
    if (dev && process.env.DISABLE_HMR === 'true') {
      config.watchOptions = {
        ignored: /.*/,
      };
    }

    // Prevent Webpack from crawling/parsing 1,748 internal ESM chunks inside mermaid@12 (130 MB),
    // which caused dev-server OOM crashes and 502 Bad Gateway errors.
    config.resolve = config.resolve || {};
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      mermaid$: `${process.cwd()}/node_modules/mermaid/dist/mermaid.min.js`,
    };
    config.module = config.module || {};
    const mermaidNoParse = /mermaid[\\/]dist[\\/]mermaid\.min\.js$/;
    const existingNoParse = config.module.noParse;
    if (!existingNoParse) {
      config.module.noParse = mermaidNoParse;
    } else if (Array.isArray(existingNoParse)) {
      config.module.noParse = [...existingNoParse, mermaidNoParse];
    } else {
      config.module.noParse = [existingNoParse, mermaidNoParse];
    }

    return config;
  },
};

export default nextConfig;
