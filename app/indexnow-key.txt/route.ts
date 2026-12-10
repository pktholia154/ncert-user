import { NextResponse } from 'next/server';
import { getIndexNowKey } from '@/lib/seo/indexnow';

export const dynamic = 'force-dynamic';

/**
 * Serves the IndexNow domain ownership verification key at `/indexnow-key.txt`.
 * Returns HTTP 404 when `INDEXNOW_KEY` is not configured.
 */
export async function GET() {
  const key = getIndexNowKey();
  if (!key) {
    return new NextResponse('IndexNow key not configured', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }

  return new NextResponse(key, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
