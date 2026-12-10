import { NextResponse } from 'next/server';
import { getCatalogManifest } from '@/lib/data/firestore-reader';

export const revalidate = 3600;

export async function GET() {
  const manifest = await getCatalogManifest();

  return NextResponse.json(manifest, {
    status: 200,
    headers: {
      'Cache-Control':
        'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400, stale-if-error=86400',
      'CDN-Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
      'Cache-Tag': 'catalog,taxonomy',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}
