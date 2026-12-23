import { revalidatePath, revalidateTag } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { clearFirestoreMemoryCache } from '@/lib/data/firestore-reader';
import {
  enqueueIndexNowPaths,
  runSmartIndexNowCycle,
} from '@/lib/seo/indexnow-scheduler';
import {
  checkAdminActionRateLimit,
  collectSitemapShardPaths,
  prewarmUrls,
  resolveSafePrewarmOrigin,
  verifyAdminFirebaseToken,
} from '@/lib/seo/prewarm';

const MAX_CUSTOM_ITEMS = 20;

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
};

/**
 * Automated, zero-secret on-demand cache purge + instant prewarm endpoint.
 * Authenticates callers via their verified Firebase Admin ID token (`Authorization: Bearer <idToken>`)
 * matching `firestore.rules` `isAdmin()`—no manual REVALIDATE_SECRET env variable required.
 *
 * Prewarms all invalidated paths BEFORE enqueueing them in the calm, rate-limited IndexNow scheduler
 * so crawlers hit hot, fresh HTML and submissions never burst aggressively.
 */
export async function POST(req: NextRequest) {
  const authHeader = req.headers.get('authorization') || '';
  const idToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';

  const adminUser = await verifyAdminFirebaseToken(idToken);
  if (!adminUser) {
    return NextResponse.json(
      { error: 'Unauthorized. Sign in with a verified admin account to purge caches.' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const rate = checkAdminActionRateLimit(`revalidate:${adminUser.uid}`, 3_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Revalidation recently triggered. Please wait a moment before retrying.' },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, 'Retry-After': String(rate.retryAfterSec) },
      },
    );
  }

  let body: {
    tags?: unknown;
    paths?: unknown;
    indexNowUrls?: unknown;
    classSlug?: unknown;
    chapterId?: unknown;
    skipPrewarm?: unknown;
  } = {};
  try {
    body = (await req.json()) as typeof body;
  } catch {
    // Allow empty body to trigger full taxonomy/catalog/sitemap purge
  }

  const purgedTags = new Set<string>(['taxonomy', 'catalog', 'sitemaps']);
  if (typeof body.classSlug === 'string' && /^[a-z0-9-]{1,64}$/i.test(body.classSlug)) {
    purgedTags.add(`class:${body.classSlug.toLowerCase()}`);
  }
  if (typeof body.chapterId === 'string' && /^[a-z0-9_-]{1,128}$/i.test(body.chapterId)) {
    purgedTags.add('chapter');
    purgedTags.add(`chapter:${body.chapterId}`);
  }
  if (Array.isArray(body.tags)) {
    for (const t of body.tags.slice(0, MAX_CUSTOM_ITEMS)) {
      if (typeof t === 'string' && /^[a-z0-9:_-]{1,80}$/i.test(t)) {
        purgedTags.add(t);
      }
    }
  }

  clearFirestoreMemoryCache();

  for (const tag of purgedTags) {
    revalidateTag(tag);
  }

  const purgedPaths: string[] = [];
  if (Array.isArray(body.paths)) {
    for (const p of body.paths.slice(0, MAX_CUSTOM_ITEMS)) {
      if (typeof p === 'string' && p.startsWith('/') && !p.startsWith('//') && p.length <= 240) {
        revalidatePath(p);
        purgedPaths.push(p);
      }
    }
  }

  // Always prewarm sitemap index, shards, core hubs, and purged pages BEFORE notifying IndexNow
  const shardPaths = body.skipPrewarm === true ? [] : await collectSitemapShardPaths();
  const prewarmTargets = ['/', '/explore', '/sitemap.xml', ...shardPaths, ...purgedPaths];
  const prewarm =
    body.skipPrewarm === true
      ? { skipped: true }
      : await prewarmUrls(prewarmTargets, {
          baseUrl: resolveSafePrewarmOrigin(req.nextUrl.origin),
          concurrency: 4,
          timeoutMs: 10000,
        });

  const indexNowCandidates = [...purgedPaths];
  if (Array.isArray(body.indexNowUrls)) {
    for (const u of body.indexNowUrls.slice(0, MAX_CUSTOM_ITEMS)) {
      if (typeof u === 'string' && u.length <= 300) {
        indexNowCandidates.push(u);
      }
    }
  }

  let indexNow: Record<string, unknown>;
  if (indexNowCandidates.length > 0) {
    const queued = await enqueueIndexNowPaths(indexNowCandidates, idToken);
    const cycle = await runSmartIndexNowCycle({
      trigger: 'revalidate',
      adminIdToken: idToken,
    });
    indexNow = {
      queued: queued.queued,
      totalQueued: queued.totalQueued,
      ran: cycle.ran,
      submitted: cycle.submission?.submitted ?? false,
      urlCount: cycle.submission?.urlCount ?? 0,
      reason: cycle.reason,
    };
  } else {
    indexNow = { queued: 0, ran: false, submitted: false, urlCount: 0, reason: 'No paths specified' };
  }

  return NextResponse.json(
    {
      revalidated: true,
      tags: Array.from(purgedTags),
      paths: purgedPaths,
      prewarm,
      indexNow,
      timestamp: new Date().toISOString(),
    },
    { status: 200, headers: NO_STORE_HEADERS },
  );
}
