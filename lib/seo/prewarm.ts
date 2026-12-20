import firebaseConfig from '@/firebase-applet-config.json';
import {
  FIRESTORE_DEFAULT_BASE,
  getAllSitemapTaxonomyData,
} from '@/lib/data/firestore-reader';
import { buildSitemapShards } from '@/lib/seo/sitemap';
import { getSiteBaseUrl } from '@/lib/seo/structured-data';

const PRIMARY_ADMIN_EMAIL = 'pardeep1984@gmail.com';
const DEFAULT_CONCURRENCY = 4;
const DEFAULT_TIMEOUT_MS = 12000;
const MAX_PREWARM_LIMIT = 500;

interface FirebaseLookupAccount {
  localId?: string;
  email?: string;
  emailVerified?: boolean;
  disabled?: boolean;
}

interface FirebaseLookupResponse {
  users?: FirebaseLookupAccount[];
}

export interface PrewarmFailure {
  path: string;
  status: number | string;
}

export interface PrewarmResult {
  baseUrl: string;
  total: number;
  warmed: number;
  failed: number;
  durationMs: number;
  failures: PrewarmFailure[];
}

async function hasAdminDoc(uid: string, idToken: string): Promise<boolean> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) return false;
  const url = `${FIRESTORE_DEFAULT_BASE}/admins/${encodeURIComponent(uid)}`;

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Verifies a Firebase ID token belongs to an enabled, email-verified admin user
 * (matching `firestore.rules` `isAdmin()`).
 */
export async function verifyAdminFirebaseToken(
  idToken: string,
): Promise<{ uid: string; email: string } | null> {
  if (!idToken || idToken.length > 4096) return null;
  const apiKey = firebaseConfig.apiKey;
  if (!apiKey) return null;

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      },
    );
    if (!lookupRes.ok) return null;

    const payload = (await lookupRes.json()) as FirebaseLookupResponse;
    const account = payload.users?.[0];
    if (!account || account.disabled || !account.emailVerified || !account.localId || !account.email) {
      return null;
    }

    const email = account.email.toLowerCase();
    if (email === PRIMARY_ADMIN_EMAIL) {
      return { uid: account.localId, email };
    }

    const isListedAdmin = await hasAdminDoc(account.localId, idToken);
    if (isListedAdmin) {
      return { uid: account.localId, email };
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Collects all live sitemap shard paths (`/sitemaps/*.xml`) so startup boot and
 * post-publish revalidation warm both `/sitemap.xml` and every shard in origin + CDN caches.
 */
export async function collectSitemapShardPaths(): Promise<string[]> {
  try {
    const bundle = await getAllSitemapTaxonomyData();
    const { manifest } = buildSitemapShards(bundle);
    return manifest.map((shard) => `/sitemaps/${shard.filename}`);
  } catch {
    return [];
  }
}

/**
 * Collects all canonical public URL paths from the live sitemap shards in priority order
 * (hubs first, followed by class chapter modules).
 */
export async function collectPrewarmPaths(maxUrls = MAX_PREWARM_LIMIT): Promise<string[]> {
  const safeLimit = Math.max(1, Math.min(MAX_PREWARM_LIMIT, Math.floor(maxUrls)));
  const bundle = await getAllSitemapTaxonomyData();
  const { manifest, shardsById } = buildSitemapShards(bundle);

  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const shard of manifest) {
    const entries = shardsById.get(shard.id) ?? [];
    for (const entry of entries) {
      if (ordered.length >= safeLimit) return ordered;
      try {
        const pathname = new URL(entry.loc).pathname || '/';
        if (!seen.has(pathname)) {
          seen.add(pathname);
          ordered.push(pathname);
        }
      } catch {
        // Ignore malformed entry URLs
      }
    }
  }

  return ordered;
}

/**
 * Generates `{ slug: string[] }` static params for `app/[...slug]/page.tsx`
 * so published classes, books, and chapter modules are pre-rendered into static HTML at build time
 * and ready on the very first crawler request.
 */
export async function collectStaticSlugParams(
  maxRoutes = MAX_PREWARM_LIMIT,
): Promise<Array<{ slug: string[] }>> {
  const paths = await collectPrewarmPaths(maxRoutes + 2);
  const params: Array<{ slug: string[] }> = [];

  for (const pathname of paths) {
    // `/` and `/explore` have dedicated static routes (`app/page.tsx` and `app/explore/page.tsx`)
    if (pathname === '/' || pathname === '/explore') continue;
    const segments = pathname.split('/').filter(Boolean);
    if (segments.length === 0) continue;
    params.push({ slug: segments });
    if (params.length >= maxRoutes) break;
  }

  return params;
}

const lastAdminActionAt = new Map<string, number>();

/**
 * Lightweight per-instance cooldown guard for privileged maintenance endpoints
 * (`/api/revalidate`, `/api/prewarm`) to prevent accidental webhook loops.
 */
export function checkAdminActionRateLimit(
  bucket: string,
  minIntervalMs = 3000,
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const prev = lastAdminActionAt.get(bucket) ?? 0;
  const elapsed = now - prev;
  if (elapsed < minIntervalMs) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((minIntervalMs - elapsed) / 1000)),
    };
  }
  lastAdminActionAt.set(bucket, now);
  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Resolves a strictly allowlisted origin for server-side prewarming.
 * Production API routes strictly target the canonical public site origin (`https://ncert-ed.com`).
 * Loopback (`127.0.0.1`) is permitted ONLY when explicitly requested by internal container boot
 * instrumentation or during local development.
 */
export function resolveSafePrewarmOrigin(
  preferredOrigin?: string,
  options?: { allowLocalLoopback?: boolean },
): string {
  const canonicalOrigin = getSiteBaseUrl().replace(/\/+$/, '');
  const localPort = Number(process.env.PORT) || 3000;
  const localOrigin = `http://127.0.0.1:${localPort}`;
  const canUseLoopback =
    options?.allowLocalLoopback === true || process.env.NODE_ENV !== 'production';

  if (preferredOrigin) {
    try {
      const parsed = new URL(preferredOrigin);
      const normalized = `${parsed.protocol}//${parsed.host}`;
      if (normalized === canonicalOrigin) {
        return canonicalOrigin;
      }
      if (
        canUseLoopback &&
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
      ) {
        return normalized;
      }
    } catch {
      // Fall through to safe default
    }
  }

  return process.env.NODE_ENV === 'production' ? canonicalOrigin : localOrigin;
}

/**
 * Warms a batch of canonical relative paths with cookie-free GET requests in bounded concurrency
 * so both Next.js ISR and CDN edge caches hold fresh HTML before search crawlers arrive.
 */
export async function prewarmUrls(
  rawPaths: string[],
  options?: {
    baseUrl?: string;
    allowLocalLoopback?: boolean;
    concurrency?: number;
    timeoutMs?: number;
  },
): Promise<PrewarmResult> {
  const startedAt = Date.now();
  const baseUrl = resolveSafePrewarmOrigin(options?.baseUrl, {
    allowLocalLoopback: options?.allowLocalLoopback,
  });
  const concurrency = Math.max(1, Math.min(8, options?.concurrency ?? DEFAULT_CONCURRENCY));
  const timeoutMs = Math.max(2000, Math.min(30000, options?.timeoutMs ?? DEFAULT_TIMEOUT_MS));

  const seen = new Set<string>();
  const paths: string[] = [];
  for (const raw of rawPaths) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.length > 280) continue;
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      paths.push(trimmed);
    }
  }

  let warmed = 0;
  const failures: PrewarmFailure[] = [];
  let cursor = 0;

  async function worker() {
    while (cursor < paths.length) {
      const idx = cursor;
      cursor += 1;
      const pathname = paths[idx];
      const targetUrl = `${baseUrl}${pathname}`;

      try {
        const res = await fetch(targetUrl, {
          method: 'GET',
          headers: {
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'User-Agent': 'NCERT-Prewarmer/1.0',
          },
          cache: 'no-store',
          redirect: 'follow',
          signal: AbortSignal.timeout(timeoutMs),
        });

        // Drain response body so Node undici releases the socket cleanly
        await res.arrayBuffer().catch(() => undefined);

        if (res.ok) {
          warmed += 1;
        } else {
          failures.push({ path: pathname, status: res.status });
        }
      } catch (err) {
        failures.push({
          path: pathname,
          status: err instanceof Error ? err.name || 'fetch_error' : 'fetch_error',
        });
      }
    }
  }

  const workerCount = Math.min(concurrency, paths.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  return {
    baseUrl,
    total: paths.length,
    warmed,
    failed: failures.length,
    durationMs: Date.now() - startedAt,
    failures: failures.slice(0, 25),
  };
}
