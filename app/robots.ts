import type { MetadataRoute } from 'next';
import { getSiteBaseUrl } from '@/lib/seo/structured-data';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteBaseUrl();
  const disallowPrivate = ['/api/', '/admin', '/account', '/checkout', '/search', '/*/progress'];

  return {
    rules: [
      {
        userAgent: [
          'Googlebot',
          'Bingbot',
          'Applebot',
          'OAI-SearchBot',
          'ChatGPT-User',
          'Claude-SearchBot',
          'PerplexityBot',
          'Google-Extended',
        ],
        allow: ['/', '/en/', '/hi/', '/_next/static/'],
        disallow: disallowPrivate,
      },
      {
        userAgent: ['GPTBot', 'ClaudeBot', 'CCBot', 'Bytespider'],
        disallow: ['/'],
      },
      {
        userAgent: '*',
        allow: ['/', '/en/', '/hi/', '/_next/static/'],
        disallow: disallowPrivate,
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
