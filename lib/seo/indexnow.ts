import { getCanonicalUrl, getSiteBaseUrl } from '@/lib/seo/structured-data';
import { NON_DEFAULT_MEDIUMS } from '@/lib/i18n/languages';

export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
export const INDEXNOW_KEY_PATTERN = /^[a-zA-Z0-9-]{8,128}$/;

/** Conservative default cap per request (IndexNow allows up to 10,000, we stay calm). */
export const INDEXNOW_DEFAULT_BATCH_SIZE = 25;
export const INDEXNOW_HARD_MAX_BATCH_SIZE = 100;

const NON_DEFAULT_MEDIUM_SET = new Set<string>(NON_DEFAULT_MEDIUMS);
const LEGACY_MODULE_ALIASES = new Set(['revision-notes', 'ncert-solutions', 'mcq-quiz']);

const DISALLOWED_EXACT_PATHS = new Set([
  '/admin',
  '/account',
  '/checkout',
  '/search',
  '/progress',
  '/profile',
  '/saved',
  '/og',
  '/sitemap.xml',
  '/robots.txt',
  '/indexnow-key.txt',
  '/manifest.webmanifest',
  '/sw.js',
  '/favicon.ico',
  '/favicon.svg',
  '/apple-touch-icon.png',
]);

const DISALLOWED_PREFIXES = [
  '/api/',
  '/_next/',
  '/assets/',
  '/.well-known/',
  '/sitemaps/',
  '/admin/',
  '/account/',
  '/checkout/',
  '/search/',
  '/pwa-',
];

export interface IndexNowSubmissionPayload {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
}

export interface IndexNowKeyInfo {
  configured: boolean;
  maskedKey: string | null;
  keyLocation: string;
  rootKeyPath: string | null;
}

export interface IndexNowPreflightResult {
  ok: boolean;
  status?: number;
  reason?: string;
  checkedAt: string;
  cached?: boolean;
}

export interface LiveUrlCheckResult {
  eligible: string[];
  skipped: Array<{ url: string; status: number | string; reason: string }>;
}

export interface IndexNowResult {
  submitted: boolean;
  status?: number;
  urlCount: number;
  submittedUrls?: string[];
  skippedUrls?: Array<{ url: string; reason: string }>;
  retryAfterMs?: number;
  reason?: string;
}

/**
 * Reads the server-only `INDEXNOW_KEY` environment variable.
 * Never exposed via `NEXT_PUBLIC_` and never hardcoded in source files.
 */
export function getIndexNowKey(): string | null {
  const raw = process.env.INDEXNOW_KEY?.trim() || '';
  if (!raw || !INDEXNOW_KEY_PATTERN.test(raw)) return null;
  return raw;
}

/**
 * Masks the IndexNow key for safe display in admin diagnostics without exposing the full string.
 */
export function maskIndexNowKey(key: string): string {
  if (key.length <= 8) return '****';
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}

/**
 * Returns non-secret metadata about the configured IndexNow verification key.
 */
export function getIndexNowKeyInfo(): IndexNowKeyInfo {
  const baseUrl = getSiteBaseUrl();
  const key = getIndexNowKey();
  if (!key) {
    return {
      configured: false,
      maskedKey: null,
      keyLocation: `${baseUrl}/indexnow-key.txt`,
      rootKeyPath: null,
    };
  }
  return {
    configured: true,
    maskedKey: maskIndexNowKey(key),
    keyLocation: `${baseUrl}/indexnow-key.txt`,
    rootKeyPath: `/${key}.txt`,
  };
}

/**
 * Strict GSC + Bing + IndexNow path eligibility policy guard.
 * Allows ONLY canonical, public, indexable URLs (never private, noindex, API, alias,
 * query-string, or redirect-normalization paths).
 */
export function isIndexNowEligiblePath(rawPath: string): {
  eligible: boolean;
  reason?: string;
} {
  if (!rawPath || typeof rawPath !== 'string') {
    return { eligible: false, reason: 'Empty path' };
  }
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return { eligible: false, reason: 'Must be a root-relative canonical path' };
  }
  if (/[\r\n\t\0]/.test(trimmed)) {
    return { eligible: false, reason: 'Invalid control character in path' };
  }
  if (trimmed.includes('?') || trimmed.includes('#')) {
    return { eligible: false, reason: 'Query/hash variants excluded for canonical compliance' };
  }

  // Must already be lowercase and free of trailing slashes (except root `/`)
  if (trimmed !== trimmed.toLowerCase()) {
    return { eligible: false, reason: 'Non-canonical uppercase path' };
  }
  if (trimmed.length > 1 && trimmed.endsWith('/')) {
    return { eligible: false, reason: 'Non-canonical trailing slash path' };
  }

  // English default lives permanently at root (never `/en` or `/en/*`)
  if (trimmed === '/en' || trimmed.startsWith('/en/')) {
    return { eligible: false, reason: 'Legacy /en prefix excluded (English lives at root)' };
  }

  // Reject private/noindex/system endpoints
  if (DISALLOWED_EXACT_PATHS.has(trimmed)) {
    return { eligible: false, reason: 'Private or system route excluded' };
  }
  for (const prefix of DISALLOWED_PREFIXES) {
    if (trimmed.startsWith(prefix)) {
      return { eligible: false, reason: 'Private or system route prefix excluded' };
    }
  }

  // Reject localized private routes (`/{medium}/progress|profile|saved`)
  const parts = trimmed.split('/').filter(Boolean);
  if (
    parts.length >= 2 &&
    NON_DEFAULT_MEDIUM_SET.has(parts[0]) &&
    (parts[1] === 'progress' || parts[1] === 'profile' || parts[1] === 'saved')
  ) {
    return { eligible: false, reason: 'Private localized student route excluded' };
  }

  // Reject 3-segment chapter root URLs (redirect to `.../overview`) and legacy module aliases
  if (parts.length === 3 && /^class-\d+$/.test(parts[0])) {
    return { eligible: false, reason: 'Redirecting 3-segment chapter URL excluded' };
  }
  if (parts.length === 4 && NON_DEFAULT_MEDIUM_SET.has(parts[0]) && /^class-\d+$/.test(parts[1])) {
    return { eligible: false, reason: 'Redirecting localized 3-segment chapter URL excluded' };
  }
  if (parts.length === 4 && /^class-\d+$/.test(parts[0]) && LEGACY_MODULE_ALIASES.has(parts[3])) {
    return { eligible: false, reason: 'Legacy module alias redirect excluded' };
  }
  if (
    parts.length === 5 &&
    NON_DEFAULT_MEDIUM_SET.has(parts[0]) &&
    /^class-\d+$/.test(parts[1]) &&
    LEGACY_MODULE_ALIASES.has(parts[4])
  ) {
    return { eligible: false, reason: 'Legacy localized module alias redirect excluded' };
  }

  return { eligible: true };
}

/**
 * Normalizes a path or same-origin URL into a canonical absolute URL and checks
 * strict IndexNow / GSC eligibility. Returns `null` if ineligible or foreign-host.
 */
export function normalizeEligibleIndexNowUrl(
  raw: string,
  expectedHost = new URL(getSiteBaseUrl()).host,
  options?: { allowRedirectCleanup?: boolean },
): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return null;

  let pathname: string;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.host !== expectedHost) return null;
      if (parsed.search || parsed.hash) return null;
      pathname = parsed.pathname || '/';
    } catch {
      return null;
    }
  } else if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    if (trimmed.includes('?') || trimmed.includes('#')) return null;
    pathname = trimmed;
  } else {
    return null;
  }

  // Canonicalize trailing slash + lowercase before checking eligibility
  let canonicalPath = pathname.toLowerCase();
  if (canonicalPath.length > 1 && canonicalPath.endsWith('/')) {
    canonicalPath = canonicalPath.replace(/\/+$/, '');
  }

  if (!options?.allowRedirectCleanup) {
    const check = isIndexNowEligiblePath(canonicalPath);
    if (!check.eligible) return null;
  } else if (
    DISALLOWED_EXACT_PATHS.has(canonicalPath) ||
    DISALLOWED_PREFIXES.some((p) => canonicalPath.startsWith(p))
  ) {
    return null;
  }

  return getCanonicalUrl(canonicalPath);
}

/**
 * Builds a spec-compliant IndexNow batch submission payload for canonical site URLs.
 * Enforces canonical host locking, deduplication, and policy eligibility filtering.
 */
export function buildIndexNowPayload(
  pathsOrUrls: readonly string[],
  key: string,
  options?: { maxBatchSize?: number; allowRedirectCleanup?: boolean },
): IndexNowSubmissionPayload | null {
  if (!INDEXNOW_KEY_PATTERN.test(key)) return null;
  const baseUrl = getSiteBaseUrl();
  const host = new URL(baseUrl).host;
  const maxBatch = Math.max(
    1,
    Math.min(INDEXNOW_HARD_MAX_BATCH_SIZE, options?.maxBatchSize ?? INDEXNOW_DEFAULT_BATCH_SIZE),
  );

  const uniqueUrls = new Set<string>();
  for (const raw of pathsOrUrls) {
    const canonical = normalizeEligibleIndexNowUrl(raw, host, {
      allowRedirectCleanup: options?.allowRedirectCleanup,
    });
    if (canonical) {
      uniqueUrls.add(canonical);
    }
    if (uniqueUrls.size >= maxBatch) break;
  }

  if (uniqueUrls.size === 0) return null;

  return {
    host,
    key,
    keyLocation: `${baseUrl}/indexnow-key.txt`,
    urlList: Array.from(uniqueUrls),
  };
}

/**
 * Parses an HTTP `Retry-After` header (seconds or HTTP-date) into milliseconds.
 */
export function parseRetryAfterMs(headerValue: string | null | undefined): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(24 * 60 * 60 * 1000, seconds * 1000);
    }
  }
  const dateMs = Date.parse(trimmed);
  if (!Number.isNaN(dateMs)) {
    const delta = dateMs - Date.now();
    if (delta > 0) {
      return Math.min(24 * 60 * 60 * 1000, delta);
    }
  }
  return undefined;
}

let cachedPreflight: { key: string; result: IndexNowPreflightResult; expiresAt: number } | null =
  null;

export function resetIndexNowPreflightCache(): void {
  cachedPreflight = null;
}

/**
 * Verifies that `${baseUrl}/indexnow-key.txt` publicly serves the exact active key
 * before dispatching batches to IndexNow (prevents 403/422 strikes).
 * Positive results are cached for 6 hours; failures for 10 minutes.
 */
export async function verifyIndexNowKeyLocation(
  key: string,
  options?: { force?: boolean; timeoutMs?: number },
): Promise<IndexNowPreflightResult> {
  const now = Date.now();
  if (
    !options?.force &&
    cachedPreflight &&
    cachedPreflight.key === key &&
    now < cachedPreflight.expiresAt
  ) {
    return { ...cachedPreflight.result, cached: true };
  }

  const baseUrl = getSiteBaseUrl();
  const keyUrl = `${baseUrl}/indexnow-key.txt`;
  const checkedAt = new Date(now).toISOString();

  try {
    const res = await fetch(keyUrl, {
      method: 'GET',
      headers: {
        Accept: 'text/plain',
        'User-Agent': 'NCERT-IndexNow-Preflight/1.0',
      },
      cache: 'no-store',
      redirect: 'manual',
      signal: AbortSignal.timeout(options?.timeoutMs ?? 6000),
    });

    if (res.status !== 200) {
      const result: IndexNowPreflightResult = {
        ok: false,
        status: res.status,
        reason: `Key file returned HTTP ${res.status} at ${keyUrl}`,
        checkedAt,
      };
      cachedPreflight = { key, result, expiresAt: now + 10 * 60 * 1000 };
      return result;
    }

    const body = (await res.text()).trim();
    if (body !== key) {
      const result: IndexNowPreflightResult = {
        ok: false,
        status: res.status,
        reason: 'Live /indexnow-key.txt content does not match configured INDEXNOW_KEY',
        checkedAt,
      };
      cachedPreflight = { key, result, expiresAt: now + 10 * 60 * 1000 };
      return result;
    }

    const result: IndexNowPreflightResult = {
      ok: true,
      status: 200,
      checkedAt,
    };
    cachedPreflight = { key, result, expiresAt: now + 6 * 60 * 60 * 1000 };
    return result;
  } catch {
    const result: IndexNowPreflightResult = {
      ok: false,
      reason: `Could not reach ${keyUrl} for key verification`,
      checkedAt,
    };
    cachedPreflight = { key, result, expiresAt: now + 10 * 60 * 1000 };
    return result;
  }
}

/**
 * Verifies every URL in a small candidate batch returns HTTP `200 OK` and is NOT
 * marked `noindex` (while warming origin/CDN caches in the exact same single pass).
 * Strictly enforces same-origin canonical host allowlist to prevent SSRF.
 */
export async function filterLiveIndexableUrls(
  urls: readonly string[],
  options?: { concurrency?: number; timeoutMs?: number },
): Promise<LiveUrlCheckResult> {
  const baseUrl = getSiteBaseUrl();
  const canonicalHost = new URL(baseUrl).host;
  const concurrency = Math.max(1, Math.min(3, options?.concurrency ?? 2));
  const timeoutMs = Math.max(2000, Math.min(12000, options?.timeoutMs ?? 8000));

  const safeUrls: string[] = [];
  const skipped: LiveUrlCheckResult['skipped'] = [];

  for (const raw of urls) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        skipped.push({ url: raw, status: 'invalid_scheme', reason: 'Unsupported URL scheme' });
        continue;
      }
      if (parsed.host !== canonicalHost) {
        skipped.push({ url: raw, status: 'foreign_host', reason: 'Host does not match canonical site' });
        continue;
      }
      safeUrls.push(`${baseUrl}${parsed.pathname}`);
    } catch {
      skipped.push({ url: raw, status: 'invalid_url', reason: 'Malformed URL' });
    }
  }

  const eligible: string[] = [];
  let cursor = 0;

  async function worker() {
    while (cursor < safeUrls.length) {
      const idx = cursor;
      cursor += 1;
      const targetUrl = safeUrls[idx];

      try {
        const res = await fetch(targetUrl, {
          method: 'GET',
          headers: {
            Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
            'User-Agent': 'NCERT-IndexNow-Verifier/1.0',
          },
          cache: 'no-store',
          redirect: 'manual',
          signal: AbortSignal.timeout(timeoutMs),
        });

        await res.arrayBuffer().catch(() => undefined);

        if (res.status !== 200) {
          skipped.push({
            url: targetUrl,
            status: res.status,
            reason: `Returned HTTP ${res.status} (only canonical 200 OK URLs are submitted)`,
          });
          continue;
        }

        const robotsHeader = (res.headers.get('x-robots-tag') || '').toLowerCase();
        if (robotsHeader.includes('noindex')) {
          skipped.push({
            url: targetUrl,
            status: res.status,
            reason: 'Excluded due to X-Robots-Tag: noindex',
          });
          continue;
        }

        eligible.push(targetUrl);
      } catch (err) {
        skipped.push({
          url: targetUrl,
          status: err instanceof Error ? err.name || 'fetch_error' : 'fetch_error',
          reason: 'Live health check timed out or failed',
        });
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, safeUrls.length) }, () => worker()),
  );

  return { eligible, skipped };
}

/**
 * Classifies an IndexNow HTTP response into a human-readable diagnostic message.
 */
export function describeIndexNowStatus(status: number): string {
  switch (status) {
    case 200:
      return 'Accepted by IndexNow';
    case 202:
      return 'Accepted (key validation pending)';
    case 400:
      return 'Bad request (invalid format)';
    case 403:
      return 'Forbidden (key not valid or verification failed)';
    case 422:
      return 'Unprocessable (URLs do not match host/keyLocation)';
    case 429:
      return 'Rate limited by IndexNow (backing off)';
    default:
      return status >= 500
        ? `IndexNow server error (HTTP ${status})`
        : `Unexpected response (HTTP ${status})`;
  }
}

/**
 * Dispatches a calm, spec-compliant IndexNow batch submission.
 * Performs optional preflight key validation and live HTTP 200 / noindex checks
 * before contacting `https://api.indexnow.org/indexnow`.
 */
export async function submitIndexNowUrls(
  pathsOrUrls: readonly string[],
  options?: {
    maxBatchSize?: number;
    skipPreflight?: boolean;
    verifyLiveUrls?: boolean;
    allowRedirectCleanup?: boolean;
  },
): Promise<IndexNowResult> {
  const key = getIndexNowKey();
  if (!key) {
    return {
      submitted: false,
      urlCount: 0,
      reason: 'INDEXNOW_KEY environment variable is not configured',
    };
  }

  const initialPayload = buildIndexNowPayload(pathsOrUrls, key, {
    maxBatchSize: options?.maxBatchSize ?? INDEXNOW_DEFAULT_BATCH_SIZE,
    allowRedirectCleanup: options?.allowRedirectCleanup,
  });
  if (!initialPayload) {
    return {
      submitted: false,
      urlCount: 0,
      reason: 'No policy-eligible canonical URLs to submit',
    };
  }

  if (!options?.skipPreflight && process.env.NODE_ENV === 'production') {
    const preflight = await verifyIndexNowKeyLocation(key);
    if (!preflight.ok) {
      return {
        submitted: false,
        status: preflight.status,
        urlCount: 0,
        reason: preflight.reason || 'Key file preflight check failed',
      };
    }
  }

  let finalUrls = initialPayload.urlList;
  const skippedUrls: Array<{ url: string; reason: string }> = [];

  if (options?.verifyLiveUrls && !options?.allowRedirectCleanup) {
    const check = await filterLiveIndexableUrls(finalUrls);
    finalUrls = check.eligible;
    for (const s of check.skipped) {
      skippedUrls.push({ url: s.url, reason: s.reason });
    }
    if (finalUrls.length === 0) {
      return {
        submitted: false,
        urlCount: 0,
        skippedUrls,
        reason: 'No URLs passed live HTTP 200 & indexable verification',
      };
    }
  }

  const finalPayload: IndexNowSubmissionPayload = {
    ...initialPayload,
    urlList: finalUrls,
  };

  try {
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'User-Agent': 'NCERT-IndexNow-Client/1.0',
      },
      body: JSON.stringify(finalPayload),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });

    const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'));
    const accepted = res.status === 200 || res.status === 202;

    return {
      submitted: accepted,
      status: res.status,
      urlCount: accepted ? finalUrls.length : 0,
      submittedUrls: accepted ? finalUrls : [],
      skippedUrls: skippedUrls.length > 0 ? skippedUrls : undefined,
      retryAfterMs,
      reason: describeIndexNowStatus(res.status),
    };
  } catch {
    return {
      submitted: false,
      urlCount: 0,
      skippedUrls: skippedUrls.length > 0 ? skippedUrls : undefined,
      reason: 'IndexNow network request failed or timed out',
    };
  }
}
