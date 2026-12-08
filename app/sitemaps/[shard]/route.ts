import { NextResponse } from 'next/server';
import { getSitemapTaxonomyByMedium } from '@/lib/data/firestore-reader';
import { buildSitemapShards, renderSitemapUrlsetXml } from '@/lib/seo/sitemap';
import { getSiteBaseUrl } from '@/lib/seo/structured-data';

export const revalidate = 3600;

const VALID_SHARD_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function GET(
  _req: Request,
  context: { params: Promise<{ shard: string }> },
) {
  const { shard } = await context.params;
  const cleanShard = shard.replace(/\.xml$/i, '').toLowerCase();

  // Redirect legacy flat medium shards (`/sitemaps/en.xml`, `/sitemaps/hi.xml`)
  // to the semantic sharded root index so GSC transitions seamlessly without duplicates.
  if (cleanShard === 'en' || cleanShard === 'hi') {
    return NextResponse.redirect(`${getSiteBaseUrl()}/sitemap.xml`, 301);
  }

  if (!VALID_SHARD_PATTERN.test(cleanShard)) {
    return new NextResponse('Sitemap shard not found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'public, max-age=0, s-maxage=60',
      },
    });
  }

  const [enTax, hiTax] = await Promise.all([
    getSitemapTaxonomyByMedium('en'),
    getSitemapTaxonomyByMedium('hi'),
  ]);

  const { shardsById } = buildSitemapShards(enTax, hiTax);
  const entries = shardsById.get(cleanShard);

  if (!entries || entries.length === 0) {
    return new NextResponse('Sitemap shard not found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': 'public, max-age=0, s-maxage=60',
      },
    });
  }

  const xml = renderSitemapUrlsetXml(entries);

  return new NextResponse(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'X-Robots-Tag': 'noindex, follow',
      'Cache-Control':
        'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400, stale-if-error=86400',
    },
  });
}
