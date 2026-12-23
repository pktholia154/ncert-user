import { NextResponse, type NextRequest } from 'next/server';
import { NON_DEFAULT_MEDIUMS } from '@/lib/i18n/languages';

const CANONICAL_HOST = 'ncert-ed.com';
const MIRROR_HOSTS = new Set([
  'www.ncert-ed.com',
  'ncert-plus.web.app',
  'ncert-plus.firebaseapp.com',
]);

const NON_DEFAULT_MEDIUM_SET = new Set<string>(NON_DEFAULT_MEDIUMS);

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

const MODULE_ALIAS_REDIRECTS: Record<string, string> = {
  'revision-notes': 'notes',
  'ncert-solutions': 'solutions',
  'mcq-quiz': 'quiz',
};

/**
 * Computes permanent canonical path normalization in a single hop:
 * - `/en` -> `/` and `/en/*` -> `/*` (English lives permanently at root)
 * - lowercase & strip trailing slash on non-root paths
 * - 3-segment chapter URLs (`/class-10/math/ch-1` or `/hi/class-10/math/ch-1`) -> `.../overview`
 * - legacy module aliases (`revision-notes`, `ncert-solutions`, `mcq-quiz`) -> canonical slugs
 */
function computeCanonicalPathname(rawPathname: string): {
  targetPath: string;
  changed: boolean;
} {
  let path = rawPathname;
  if (path.length > 1 && path.endsWith('/')) {
    path = path.replace(/\/+$/, '');
  }
  path = path.toLowerCase();

  // Strip legacy `/en` prefix -> permanent root `/` or `/*`
  if (path === '/en') {
    path = '/';
  } else if (path.startsWith('/en/')) {
    path = path.slice(3) || '/';
  }

  // Canonicalize legacy 3-segment chapter root URLs to `.../overview`
  // and collapse legacy module aliases in the exact same single 301 hop
  const parts = path.split('/').filter(Boolean);
  if (parts.length === 3 && /^class-\d+$/.test(parts[0])) {
    path = `/${parts[0]}/${parts[1]}/${parts[2]}/overview`;
  } else if (
    parts.length === 4 &&
    NON_DEFAULT_MEDIUM_SET.has(parts[0]) &&
    /^class-\d+$/.test(parts[1])
  ) {
    path = `/${parts[0]}/${parts[1]}/${parts[2]}/${parts[3]}/overview`;
  } else if (parts.length === 4 && /^class-\d+$/.test(parts[0]) && MODULE_ALIAS_REDIRECTS[parts[3]]) {
    path = `/${parts[0]}/${parts[1]}/${parts[2]}/${MODULE_ALIAS_REDIRECTS[parts[3]]}`;
  } else if (
    parts.length === 5 &&
    NON_DEFAULT_MEDIUM_SET.has(parts[0]) &&
    /^class-\d+$/.test(parts[1]) &&
    MODULE_ALIAS_REDIRECTS[parts[4]]
  ) {
    path = `/${parts[0]}/${parts[1]}/${parts[2]}/${parts[3]}/${MODULE_ALIAS_REDIRECTS[parts[4]]}`;
  }

  return {
    targetPath: path,
    changed: path !== rawPathname,
  };
}

export function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const effectiveHost = getEffectiveHost(request);
  const isRawOriginHost = effectiveHost.endsWith('.run.app');

  const activeIndexNowKey = process.env.INDEXNOW_KEY?.trim() || '';
  if (
    activeIndexNowKey &&
    /^[a-zA-Z0-9-]{8,128}$/.test(activeIndexNowKey) &&
    pathname === `/${activeIndexNowKey}.txt`
  ) {
    const keyUrl = request.nextUrl.clone();
    keyUrl.pathname = '/indexnow-key.txt';
    return NextResponse.rewrite(keyUrl);
  }

  // Skip static assets, PWA manifest/SW/icons, OG image generator, sitemaps, and API routes
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/.well-known/') ||
    pathname === '/og' ||
    pathname === '/sitemap.xml' ||
    pathname.startsWith('/sitemaps/') ||
    pathname === '/robots.txt' ||
    pathname === '/indexnow-key.txt' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/sw.js' ||
    pathname === '/apple-touch-icon.png' ||
    pathname.startsWith('/pwa-') ||
    pathname === '/favicon.ico' ||
    pathname === '/favicon.svg'
  ) {
    return NextResponse.next();
  }

  // 1. Single-hop 301 mirror-domain lock + permanent URL normalization
  //    (www.ncert-ed.com / *.web.app / *.firebaseapp.com -> https://ncert-ed.com,
  //     /en/* -> /*, lowercase path, strip trailing slash, strip ?page=1,
  //     3-segment chapter URLs -> .../overview, legacy module aliases -> canonical slugs)
  const isMirrorHost = MIRROR_HOSTS.has(effectiveHost);
  const { targetPath, changed: pathChanged } = computeCanonicalPathname(pathname);
  const hasPageOne = searchParams.get('page') === '1';

  if (isMirrorHost || pathChanged || hasPageOne) {
    const cleanedParams = new URLSearchParams(searchParams);
    if (hasPageOne) {
      cleanedParams.delete('page');
    }
    const queryString = cleanedParams.toString();

    if (isMirrorHost) {
      const destination = `https://${CANONICAL_HOST}${targetPath}${queryString ? `?${queryString}` : ''}`;
      const mirrorRedirect = NextResponse.redirect(destination, 301);
      mirrorRedirect.headers.set(
        'Cache-Control',
        'public, max-age=300, s-maxage=86400, stale-while-revalidate=86400',
      );
      return mirrorRedirect;
    }

    const normalizedUrl = request.nextUrl.clone();
    normalizedUrl.pathname = targetPath;
    if (hasPageOne) {
      normalizedUrl.searchParams.delete('page');
    }
    const redirectResponse = NextResponse.redirect(normalizedUrl, 301);
    redirectResponse.headers.set(
      'Cache-Control',
      'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400',
    );
    return redirectResponse;
  }

  // 2. Origin Crawl Protection, Private Route No-Store & Marketing Query Cap
  const response = NextResponse.next();

  if (isRawOriginHost) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

  const isPrivateStudentRoute =
    pathname === '/progress' ||
    pathname === '/profile' ||
    pathname === '/saved' ||
    pathname.endsWith('/progress') ||
    pathname.endsWith('/profile') ||
    pathname.endsWith('/saved');

  if (isPrivateStudentRoute) {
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
    '/((?!_next/static|_next/image|assets/|sitemap\\.xml|sitemaps/|robots\\.txt|indexnow-key\\.txt|favicon.ico|favicon.svg|manifest.webmanifest|sw.js|apple-touch-icon.png|pwa-).*)',
  ],
};
