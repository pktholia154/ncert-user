import { NextResponse } from 'next/server';
import { getAllSitemapTaxonomyData } from '@/lib/data/firestore-reader';
import { buildSitemapShards, renderSitemapIndexXml } from '@/lib/seo/sitemap';

export const revalidate = 3600;

export async function GET() {
  let manifest: ReturnType<typeof buildSitemapShards>['manifest'] = [];
  try {
    const bundle = await getAllSitemapTaxonomyData();
    manifest = buildSitemapShards(bundle).manifest;
  } catch {
    manifest = [];
  }

  // Never serve or edge-cache an empty 200 OK sitemap index during transient upstream outages.
  if (manifest.length === 0) {
    return new NextResponse('Sitemap temporarily unavailable', {
      status: 503,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Retry-After': '300',
        'Cache-Control': 'private, no-store, max-age=0',
        'CDN-Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }

  const xml = renderSitemapIndexXml(manifest);

  return new NextResponse(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'X-Robots-Tag': 'noindex, follow',
      'Cache-Control':
        'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400, stale-if-error=86400',
      'CDN-Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
      'Cache-Tag': 'sitemaps,taxonomy',
    },
  });
}
