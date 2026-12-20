import { NextResponse } from 'next/server';
import { getCatalogManifest } from '@/lib/data/firestore-reader';

export const revalidate = 3600;

export async function GET() {
  try {
    const manifest = await getCatalogManifest();

    return NextResponse.json(manifest, {
      status: 200,
      headers: {
        'Cache-Control':
          'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400, stale-if-error=86400',
        'CDN-Cache-Control':
          'public, max-age=3600, stale-while-revalidate=86400, stale-if-error=86400',
        'Cache-Tag': 'catalog,taxonomy',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Catalog temporarily unavailable' },
      {
        status: 503,
        headers: {
          'Retry-After': '60',
          'Cache-Control': 'private, no-store, max-age=0',
          'CDN-Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      },
    );
  }
}
