import { getCanonicalUrl, getSiteBaseUrl } from '@/lib/seo/structured-data';

const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
const INDEXNOW_KEY_PATTERN = /^[a-zA-Z0-9-]{8,128}$/;

export interface IndexNowSubmissionPayload {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
}

export interface IndexNowResult {
  submitted: boolean;
  status?: number;
  urlCount: number;
  reason?: string;
}

export function getIndexNowKey(): string | null {
  const raw = process.env.INDEXNOW_KEY?.trim() || '';
  if (!raw || !INDEXNOW_KEY_PATTERN.test(raw)) return null;
  return raw;
}

/**
 * Builds a spec-compliant IndexNow batch submission payload for canonical site URLs.
 */
export function buildIndexNowPayload(
  pathsOrUrls: readonly string[],
  key: string,
): IndexNowSubmissionPayload | null {
  if (!INDEXNOW_KEY_PATTERN.test(key)) return null;
  const baseUrl = getSiteBaseUrl();
  const host = new URL(baseUrl).host;

  const uniqueUrls = new Set<string>();
  for (const raw of pathsOrUrls) {
    if (!raw || typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      try {
        const parsed = new URL(trimmed);
        if (parsed.host === host) {
          uniqueUrls.add(getCanonicalUrl(parsed.pathname));
        }
      } catch {
        // Skip invalid URL
      }
    } else if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
      uniqueUrls.add(getCanonicalUrl(trimmed));
    }
    if (uniqueUrls.size >= 10000) break;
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
 * Dispatches an event-driven IndexNow ping upon content publish, update, or removal.
 * Non-blocking and safe when `INDEXNOW_KEY` is not yet configured.
 */
export async function submitIndexNowUrls(pathsOrUrls: readonly string[]): Promise<IndexNowResult> {
  const key = getIndexNowKey();
  if (!key) {
    return { submitted: false, urlCount: 0, reason: 'INDEXNOW_KEY not configured' };
  }

  const payload = buildIndexNowPayload(pathsOrUrls, key);
  if (!payload) {
    return { submitted: false, urlCount: 0, reason: 'No valid canonical URLs to submit' };
  }

  try {
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    return {
      submitted: res.ok || res.status === 202,
      status: res.status,
      urlCount: payload.urlList.length,
    };
  } catch {
    return {
      submitted: false,
      urlCount: payload.urlList.length,
      reason: 'IndexNow network request failed',
    };
  }
}
