import { NextResponse, type NextRequest } from 'next/server';
import { resolveRouteRegistryEntry } from '@/lib/data/firestore-reader';

const MARKETING_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'gclid',
  'fbclid',
];

export function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // Skip static assets and API routes
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/.well-known/') ||
    pathname === '/sitemap.xml' ||
    pathname.startsWith('/sitemaps/') ||
    pathname === '/robots.txt' ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next();
  }

  // 1. Intercept route_registry 301 redirects & 410 Gone tombstones
  const registryMatch = resolveRouteRegistryEntry(pathname);
  if (registryMatch) {
    if (registryMatch.statusCode === 410) {
      return new NextResponse(
        '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>410 Gone | NCERT+ Studio</title></head><body><main><h1>410 Gone</h1><p>This archived NCERT syllabus page has been permanently removed.</p><p><a href="/en">Return to NCERT+ Studio</a></p></main></body></html>',
        {
          status: 410,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'X-Robots-Tag': 'noindex',
            'Cache-Control': 'public, max-age=0, s-maxage=3600',
          },
        },
      );
    }

    if (registryMatch.statusCode === 301 && registryMatch.toPath) {
      const targetUrl = request.nextUrl.clone();
      targetUrl.pathname = registryMatch.toPath;
      return NextResponse.redirect(targetUrl, 301);
    }
  }

  // 2. Single-hop 301 URL normalization: lowercase path, strip trailing slash, strip ?page=1
  const hasUppercase = /[A-Z]/.test(pathname);
  const hasTrailingSlash = pathname.length > 1 && pathname.endsWith('/');
  const hasPageOne = searchParams.get('page') === '1';

  if (hasUppercase || hasTrailingSlash || hasPageOne) {
    const normalizedUrl = request.nextUrl.clone();
    normalizedUrl.pathname = (hasTrailingSlash ? pathname.slice(0, -1) : pathname).toLowerCase();
    if (hasPageOne) {
      normalizedUrl.searchParams.delete('page');
    }
    return NextResponse.redirect(normalizedUrl, 301);
  }

  // 3. Split Document vs. RSC/Client-Router Caching Headers (Pillar 2)
  const response = NextResponse.next();
  const isRscRequest =
    request.headers.get('rsc') === '1' ||
    request.headers.has('next-router-state-tree') ||
    request.headers.has('next-router-prefetch');

  if (isRscRequest) {
    response.headers.set('Cache-Control', 'private, no-cache, no-store, max-age=0');
  } else {
    const hasMarketingParam = MARKETING_PARAMS.some((p) => searchParams.has(p));
    if (hasMarketingParam) {
      response.headers.set('Cache-Control', 'public, max-age=0, s-maxage=60');
    } else if (pathname.endsWith('/progress')) {
      response.headers.set('Cache-Control', 'private, no-cache, no-store, max-age=0');
      response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    } else {
      response.headers.set(
        'Cache-Control',
        'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400, stale-if-error=86400',
      );
      response.headers.set('Vary', 'Accept-Encoding, RSC, Next-Router-State-Tree, Next-Router-Prefetch');
    }
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
