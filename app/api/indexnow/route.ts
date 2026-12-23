import { NextRequest, NextResponse } from 'next/server';
import { getIndexNowKey, verifyIndexNowKeyLocation } from '@/lib/seo/indexnow';
import {
  clearIndexNowPause,
  getIndexNowStatusSnapshot,
  runSmartIndexNowCycle,
  updateIndexNowPolicy,
  type IndexNowPolicyConfig,
} from '@/lib/seo/indexnow-scheduler';
import {
  checkAdminActionRateLimit,
  verifyAdminFirebaseToken,
} from '@/lib/seo/prewarm';

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
};

function extractBearerToken(req: NextRequest): string {
  const authHeader = req.headers.get('authorization') || '';
  return authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
}

/**
 * Admin-only IndexNow automation diagnostics endpoint.
 * Hydrates durable history from Firestore via the caller's verified Firebase Admin ID token
 * and never exposes the raw `INDEXNOW_KEY`.
 */
export async function GET(req: NextRequest) {
  const idToken = extractBearerToken(req);
  const adminUser = await verifyAdminFirebaseToken(idToken);
  if (!adminUser) {
    return NextResponse.json(
      { error: 'Unauthorized. Sign in with a verified admin account to view IndexNow status.' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const status = await getIndexNowStatusSnapshot({
    adminIdToken: idToken,
    includeLiveCounts: true,
  });

  return NextResponse.json(status, { status: 200, headers: NO_STORE_HEADERS });
}

/**
 * Admin-only IndexNow cycle trigger:
 * - `action: 'run'` -> submits one calm, rate-limited, verified delta batch
 * - `action: 'dry-run'` -> previews eligible URLs without making external calls
 * - `action: 'verify-key'` -> checks live `/indexnow-key.txt` ownership verification
 * - `action: 'resume'` -> clears any active backoff pause window
 */
export async function POST(req: NextRequest) {
  const idToken = extractBearerToken(req);
  const adminUser = await verifyAdminFirebaseToken(idToken);
  if (!adminUser) {
    return NextResponse.json(
      { error: 'Unauthorized. Sign in with a verified admin account to manage IndexNow.' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const rate = checkAdminActionRateLimit(`indexnow-post:${adminUser.uid}`, 5_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Please wait a few seconds before triggering another IndexNow action.' },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, 'Retry-After': String(rate.retryAfterSec) },
      },
    );
  }

  let body: { action?: unknown } = {};
  try {
    body = (await req.json()) as { action?: unknown };
  } catch {
    // Default to 'run'
  }

  const action = typeof body.action === 'string' ? body.action.trim().toLowerCase() : 'run';

  if (action === 'verify-key') {
    const key = getIndexNowKey();
    if (!key) {
      return NextResponse.json(
        {
          ok: false,
          reason: 'INDEXNOW_KEY environment variable is not configured on the server',
        },
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }
    const preflight = await verifyIndexNowKeyLocation(key, { force: true });
    return NextResponse.json(preflight, { status: 200, headers: NO_STORE_HEADERS });
  }

  if (action === 'resume') {
    const resumed = await clearIndexNowPause(idToken);
    return NextResponse.json(
      {
        resumed: true,
        ...resumed,
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }

  if (action !== 'run' && action !== 'dry-run') {
    return NextResponse.json(
      { error: 'Invalid action. Use "run", "dry-run", "verify-key", or "resume".' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const result = await runSmartIndexNowCycle({
    trigger: 'manual',
    adminIdToken: idToken,
    dryRun: action === 'dry-run',
  });

  return NextResponse.json(result, { status: 200, headers: NO_STORE_HEADERS });
}

/**
 * Admin-only policy update endpoint. All values are clamped server-side to conservative,
 * search-engine-safe boundaries (never aggressive).
 */
export async function PATCH(req: NextRequest) {
  const idToken = extractBearerToken(req);
  const adminUser = await verifyAdminFirebaseToken(idToken);
  if (!adminUser) {
    return NextResponse.json(
      { error: 'Unauthorized. Sign in with a verified admin account to update IndexNow policy.' },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const rate = checkAdminActionRateLimit(`indexnow-patch:${adminUser.uid}`, 2_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Please wait a moment before updating IndexNow settings again.' },
      {
        status: 429,
        headers: { ...NO_STORE_HEADERS, 'Retry-After': String(rate.retryAfterSec) },
      },
    );
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const patch: Partial<IndexNowPolicyConfig> = {};
  if (typeof body.enabled === 'boolean') patch.enabled = body.enabled;
  if (typeof body.batchSize === 'number') patch.batchSize = body.batchSize;
  if (typeof body.dailyLimit === 'number') patch.dailyLimit = body.dailyLimit;
  if (typeof body.minIntervalMinutes === 'number') patch.minIntervalMinutes = body.minIntervalMinutes;
  if (typeof body.urlCooldownHours === 'number') patch.urlCooldownHours = body.urlCooldownHours;

  const updated = await updateIndexNowPolicy(patch, idToken);
  return NextResponse.json(updated, { status: 200, headers: NO_STORE_HEADERS });
}
