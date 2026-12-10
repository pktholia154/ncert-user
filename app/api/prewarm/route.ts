import { NextRequest, NextResponse } from 'next/server';
import {
  checkAdminActionRateLimit,
  collectPrewarmPaths,
  prewarmUrls,
  resolveSafePrewarmOrigin,
  verifyAdminFirebaseToken,
} from '@/lib/seo/prewarm';

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
};

/**
 * Admin-authenticated prewarm endpoint.
 * Warms canonical HTML pages and XML sitemaps in both origin ISR and CDN edge caches
 * so search crawlers immediately receive pre-rendered, hot-cached HTML on first hit.
 */
export async function POST(req: NextRequest) {
  const authHeader = req.headers.get('authorization') || '';
  const idToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';

  const adminUser = await verifyAdminFirebaseToken(idToken);
  if (!adminUser) {
    return NextResponse.json(
      { error: 'Unauthorized. Sign in with a verified admin account to prewarm pages.' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const rate = checkAdminActionRateLimit(`prewarm:${adminUser.uid}`, 10_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Prewarm recently triggered. Please wait a few seconds before retrying.' },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, 'Retry-After': String(rate.retryAfterSec) },
      },
    );
  }

  let body: {
    paths?: unknown;
    limit?: unknown;
    includeSitemap?: unknown;
  } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    // Allow empty body to warm all canonical published URLs
  }

  const limit =
    typeof body.limit === 'number' && Number.isFinite(body.limit)
      ? Math.max(1, Math.min(500, Math.floor(body.limit)))
      : 200;

  let targetPaths: string[] = [];
  if (Array.isArray(body.paths) && body.paths.length > 0) {
    targetPaths = body.paths
      .slice(0, limit)
      .filter(
        (p): p is string =>
          typeof p === 'string' && p.startsWith('/') && !p.startsWith('//') && p.length <= 280,
      );
  } else {
    targetPaths = await collectPrewarmPaths(limit);
  }

  if (body.includeSitemap !== false) {
    targetPaths = ['/sitemap.xml', ...targetPaths];
  }

  const preferredOrigin = resolveSafePrewarmOrigin(req.nextUrl.origin);
  const result = await prewarmUrls(targetPaths, {
    baseUrl: preferredOrigin,
    concurrency: 4,
    timeoutMs: 12000,
  });

  return NextResponse.json(
    {
      prewarmed: true,
      ...result,
      timestamp: new Date().toISOString(),
    },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
