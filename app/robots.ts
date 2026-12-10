import type { MetadataRoute } from 'next';
import { getSiteBaseUrl } from '@/lib/seo/structured-data';

/**
 * RFC 9309-compliant robots.txt tailored for modern Search & AI Citation indexing:
 * - Explicitly ALLOWS traditional search engines, Google AI Overviews/AI Mode,
 *   and real-time AI Search / User-Triggered Citation fetchers (driving referral traffic).
 * - Explicitly BLOCKS unlicensed bulk AI model-training & corpus scrapers.
 * - Preserves full access to rendering assets (`/_next/static/`, `/_next/image`, `/og`)
 *   while blocking private routes, Next.js wire payloads, and parameter crawl traps.
 */
export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteBaseUrl();

  const allowPublicAndAssets = [
    '/',
    '/og',
    '/_next/static/',
    '/_next/image',
  ];

  const disallowPrivateAndTraps = [
    '/api/',
    '/_next/data/',
    '/admin',
    '/account',
    '/checkout',
    '/search',
    '/progress',
    '/profile',
    '/saved',
    '/*/progress',
    '/*/profile',
    '/*/saved',
    '/*?tier=*',
    '/*?quiz=*',
    '/*?sort=*',
    '/*?filter=*',
    '/*?q=*',
  ];

  const searchAndAiCitationBots = [
    // Core Search Engines & Visual / AI Overview Crawlers
    'Googlebot',
    'Googlebot-Image',
    'Google-Extended',
    'Bingbot',
    'Applebot',
    'DuckDuckBot',
    'DuckAssistBot',
    'Bravebot',
    // Real-Time AI Search Indexers & User-Triggered Citation Fetchers
    'OAI-SearchBot',
    'ChatGPT-User',
    'Claude-SearchBot',
    'Claude-User',
    'PerplexityBot',
    'Perplexity-User',
    'MistralAI-User',
    'Meta-ExternalFetcher',
  ];

  const bulkAiTrainingScrapers = [
    'GPTBot',
    'ClaudeBot',
    'anthropic-ai',
    'Applebot-Extended',
    'Meta-ExternalAgent',
    'CCBot',
    'Bytespider',
    'cohere-training-data-crawler',
    'AI2Bot',
    'Diffbot',
    'Omgilibot',
    'ImagesiftBot',
    'Timpibot',
  ];

  return {
    rules: [
      {
        userAgent: searchAndAiCitationBots,
        allow: allowPublicAndAssets,
        disallow: disallowPrivateAndTraps,
      },
      {
        userAgent: bulkAiTrainingScrapers,
        disallow: ['/'],
      },
      {
        userAgent: '*',
        allow: allowPublicAndAssets,
        disallow: disallowPrivateAndTraps,
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
