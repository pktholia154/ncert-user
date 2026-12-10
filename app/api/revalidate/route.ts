import { revalidatePath, revalidateTag } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import firebaseConfig from '@/firebase-applet-config.json';
import { submitIndexNowUrls } from '@/lib/seo/indexnow';

const PRIMARY_ADMIN_EMAIL = 'pardeep1984@gmail.com';
const MAX_CUSTOM_ITEMS = 20;

interface FirebaseLookupAccount {
  localId?: string;
  email?: string;
  emailVerified?: boolean;
  disabled?: boolean;
}

interface FirebaseLookupResponse {
  users?: FirebaseLookupAccount[];
}

async function hasAdminDoc(uid: string, idToken: string): Promise<boolean> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) return false;
  const projectId = firebaseConfig.projectId;
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/admins/${encodeURIComponent(uid)}`;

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

async function verifyAdminFirebaseToken(idToken: string): Promise<{ uid: string; email: string } | null> {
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
 * Automated, zero-secret on-demand cache purge endpoint.
 * Authenticates callers via their verified Firebase Admin ID token (`Authorization: Bearer <idToken>`)
 * matching `firestore.rules` `isAdmin()`—no manual REVALIDATE_SECRET env variable required.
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
      {
        status: 401,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      },
    );
  }

  let body: {
    tags?: unknown;
    paths?: unknown;
    indexNowUrls?: unknown;
    classSlug?: unknown;
    chapterId?: unknown;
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

  const indexNowCandidates = [...purgedPaths];
  if (Array.isArray(body.indexNowUrls)) {
    for (const u of body.indexNowUrls.slice(0, MAX_CUSTOM_ITEMS)) {
      if (typeof u === 'string' && u.length <= 300) {
        indexNowCandidates.push(u);
      }
    }
  }

  const indexNow =
    indexNowCandidates.length > 0
      ? await submitIndexNowUrls(indexNowCandidates)
      : { submitted: false, urlCount: 0, reason: 'No paths specified' };

  return NextResponse.json(
    {
      revalidated: true,
      tags: Array.from(purgedTags),
      paths: purgedPaths,
      indexNow,
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    },
  );
}
