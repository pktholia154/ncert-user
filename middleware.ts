import { NextResponse, type NextRequest } from 'next/server';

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
  'source',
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

  // Skip static assets, PWA manifest/SW/icons, OG image generator, and API routes
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/.well-known/') ||
    pathname === '/og' ||
    pathname === '/sitemap.xml' ||
    pathname.startsWith('/sitemaps/') ||
    pathname === '/robots.txt' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/sw.js' ||
    pathname === '/apple-touch-icon.png' ||
    pathname.startsWith('/pwa-') ||
    pathname === '/favicon.ico' ||
    pathname === '/favicon.svg'
  ) {
    return NextResponse.next();
  }

  // 1. Dynamically normalize legacy medium-less `/class-{n}...` URLs via single-hop 301
  if (/^\/class-\d+(\/|$)/i.test(pathname)) {
    const cleanLegacyPath = pathname.replace(/\/+$/, '').toLowerCase();
    const parts = cleanLegacyPath.split('/').filter(Boolean);
    // Legacy chapter root `/class-N/subject/chapter-slug` redirects to `/en/.../overview`
    const targetPath =
      parts.length === 3
        ? `/en${cleanLegacyPath}/overview`
        : `/en${cleanLegacyPath}`;

    if (MIRROR_HOSTS.has(effectiveHost)) {
      return NextResponse.redirect(new URL(`https://${CANONICAL_HOST}${targetPath}`), 301);
    }
    const targetUrl = request.nextUrl.clone();
    targetUrl.pathname = targetPath;
    return NextResponse.redirect(targetUrl, 301);
  }

  // 2. Single-hop 301/308 mirror-domain lock + URL normalization + root `/en` canonicalization
  //    (www.ncert-ed.com / *.web.app / *.firebaseapp.com -> https://ncert-ed.com,
  //     `/` -> `/en`, lowercase path, strip trailing slash, strip ?page=1)
  const isMirrorHost = MIRROR_HOSTS.has(effectiveHost);
  const isRootPath = pathname === '/';
  const hasUppercase = /[A-Z]/.test(pathname);
  const hasTrailingSlash = pathname.length > 1 && pathname.endsWith('/');
  const hasPageOne = searchParams.get('page') === '1';

  if (isMirrorHost || isRootPath || hasUppercase || hasTrailingSlash || hasPageOne) {
    const normalizedPath = (hasTrailingSlash ? pathname.slice(0, -1) : pathname).toLowerCase();
    const targetPath = normalizedPath === '/' ? '/en' : normalizedPath;
    const cleanedParams = new URLSearchParams(searchParams);
    if (hasPageOne) {
      cleanedParams.delete('page');
    }
    const queryString = cleanedParams.toString();

    if (isMirrorHost) {
      const destination = `https://${CANONICAL_HOST}${targetPath}${queryString ? `?${queryString}` : ''}`;
      return NextResponse.redirect(destination, 301);
    }

    const normalizedUrl = request.nextUrl.clone();
    normalizedUrl.pathname = targetPath;
    if (hasPageOne) {
      normalizedUrl.searchParams.delete('page');
    }
    const redirectResponse = NextResponse.redirect(normalizedUrl, 308);
    redirectResponse.headers.set('Cache-Control', 'public, max-age=0, s-maxage=900, must-revalidate');
    return redirectResponse;
  }

  // 3. Origin Crawl Protection & Marketing Query Cap
  //    HTML vs. RSC split caching headers (`s-maxage=900` vs `no-store`) are enforced
  //    in `next.config.ts` `headers()` where raw `rsc` headers are evaluated before Next.js strips them.
  const response = NextResponse.next();

  if (isRawOriginHost) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

  if (
    pathname.endsWith('/progress') ||
    pathname.endsWith('/profile') ||
    pathname.endsWith('/saved')
  ) {
    response.headers.set('Cache-Control', 'private, no-cache, no-store, max-age=0');
    response.headers.set('CDN-Cache-Control', 'no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  } else {
    const hasMarketingParam = MARKETING_PARAMS.some((p) => searchParams.has(p));
    if (hasMarketingParam) {
      response.headers.set('Cache-Control', 'public, max-age=0, s-maxage=60, must-revalidate');
      response.headers.set('CDN-Cache-Control', 'public, max-age=60, must-revalidate');
    }
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|favicon.svg|manifest.webmanifest|sw.js|apple-touch-icon.png|pwa-).*)',
  ],
};
