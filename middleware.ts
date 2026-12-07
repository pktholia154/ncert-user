import { NextResponse, type NextRequest } from 'next/server';
import { resolveRouteRegistryEntry } from '@/lib/data/firestore-reader';

const CANONICAL_HOST = 'ncert-ed.com';
const MIRROR_HOSTS = new Set([
  'www.ncert-ed.com',
  'ncert-plus.web.app',
  'ncert-plus.firebaseapp.com',
]);

const MARKETING_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'gclid',
  'fbclid',
];

function getEffectiveHost(request: NextRequest): string {
  const rawHost =
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    request.nextUrl.hostname ||
    '';
  return rawHost.split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
}

export function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const effectiveHost = getEffectiveHost(request);
  const isRawOriginHost = effectiveHost.endsWith('.run.app');

  // Skip static assets and API routes
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/.well-known/') ||
    pathname === '/sitemap.xml' ||
    pathname.startsWith('/sitemaps/') ||
    pathname === '/robots.txt' ||
    pathname === '/favicon.ico' ||
    pathname === '/favicon.svg'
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
      if (MIRROR_HOSTS.has(effectiveHost)) {
        const target = new URL(`https://${CANONICAL_HOST}${registryMatch.toPath}`);
        return NextResponse.redirect(target, 301);
      }
      const targetUrl = request.nextUrl.clone();
      targetUrl.pathname = registryMatch.toPath;
      return NextResponse.redirect(targetUrl, 301);
    }
  }

  // 2. Single-hop 301 mirror-domain lock + URL normalization
  //    (www.ncert-ed.com / *.web.app / *.firebaseapp.com -> https://ncert-ed.com,
  //     lowercase path, strip trailing slash, strip ?page=1)
  const isMirrorHost = MIRROR_HOSTS.has(effectiveHost);
  const hasUppercase = /[A-Z]/.test(pathname);
  const hasTrailingSlash = pathname.length > 1 && pathname.endsWith('/');
  const hasPageOne = searchParams.get('page') === '1';

  if (isMirrorHost || hasUppercase || hasTrailingSlash || hasPageOne) {
    const normalizedPath = (hasTrailingSlash ? pathname.slice(0, -1) : pathname).toLowerCase();
    const cleanedParams = new URLSearchParams(searchParams);
    if (hasPageOne) {
      cleanedParams.delete('page');
    }
    const queryString = cleanedParams.toString();

    if (isMirrorHost) {
      const targetPath = normalizedPath === '/' ? '/en' : normalizedPath;
      const destination = `https://${CANONICAL_HOST}${targetPath}${queryString ? `?${queryString}` : ''}`;
      return NextResponse.redirect(destination, 301);
    }

    const normalizedUrl = request.nextUrl.clone();
    normalizedUrl.pathname = normalizedPath;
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

  if (isRawOriginHost) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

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
  matcher: ['/((?!_next/static|_next/image|favicon.ico|favicon.svg).*)'],
};
