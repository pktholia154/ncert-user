import { NextResponse } from 'next/server';
import { SUPPORTED_MEDIUMS } from '@/lib/i18n/languages';
import { getAllSitemapTaxonomyData } from '@/lib/data/firestore-reader';
import { buildSitemapShards, renderSitemapUrlsetXml } from '@/lib/seo/sitemap';
import { getSiteBaseUrl } from '@/lib/seo/structured-data';

export const revalidate = 3600;

const VALID_SHARD_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LEGACY_FLAT_MEDIUMS = new Set<string>(SUPPORTED_MEDIUMS);

export async function GET(
  _req: Request,
  context: { params: Promise<{ shard: string }> },
) {
  const { shard } = await context.params;
  const hasXmlExt = /\.xml$/i.test(shard);
  const cleanShard = shard.replace(/\.xml$/i, '').toLowerCase();

  // Redirect legacy flat medium shards (`/sitemaps/en.xml`, `/sitemaps/hi.xml`, ...)
  // to the semantic sharded root index so GSC transitions seamlessly without duplicates.
  if (LEGACY_FLAT_MEDIUMS.has(cleanShard)) {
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

  // Enforce canonical lowercase `.xml` shard URLs (no duplicate extensionless sitemap URLs)
  if (!hasXmlExt || shard !== `${cleanShard}.xml`) {
    return NextResponse.redirect(`${getSiteBaseUrl()}/sitemaps/${cleanShard}.xml`, 301);
  }

  let manifest: ReturnType<typeof buildSitemapShards>['manifest'] = [];
  let shardsById: ReturnType<typeof buildSitemapShards>['shardsById'] = new Map();
  try {
    const bundle = await getAllSitemapTaxonomyData();
    const built = buildSitemapShards(bundle);
    manifest = built.manifest;
    shardsById = built.shardsById;
  } catch {
    manifest = [];
  }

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
        'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400, stale-if-error=86400',
      'CDN-Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
      'Cache-Tag': 'sitemaps,taxonomy',
    },
  });
}
