import { NextResponse } from 'next/server';
import { SUPPORTED_MEDIUMS } from '@/lib/i18n/languages';
import { getAllSitemapTaxonomyData } from '@/lib/data/firestore-reader';
import {
  SITEMAP_XML_RESPONSE_HEADERS,
  renderSitemapUrlsetXml,
  resolveSitemapBundleWithFallback,
} from '@/lib/seo/sitemap';
import { getSiteBaseUrl } from '@/lib/seo/structured-data';

export const revalidate = 3600;
export const dynamicParams = true;

const VALID_SHARD_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LEGACY_FLAT_MEDIUMS = new Set<string>(SUPPORTED_MEDIUMS);

/**
 * Pre-renders every published sitemap shard into static ISR XML at build time
 * so the very first Googlebot crawl hits warm static output with zero cold-start 503s.
 */
export async function generateStaticParams(): Promise<Array<{ shard: string }>> {
  const built = await resolveSitemapBundleWithFallback(getAllSitemapTaxonomyData);
  if (!built || built.manifest.length === 0) {
    return [];
  }
  return built.manifest.map((item) => ({ shard: item.filename }));
}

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

  const built = await resolveSitemapBundleWithFallback(getAllSitemapTaxonomyData);

  // Throw rather than returning 503 so Next.js ISR continues serving the pre-rendered
  // or previously cached 200 OK shard XML during transient upstream hiccups.
  if (!built || built.manifest.length === 0) {
    throw new Error(`Sitemap shard "${cleanShard}.xml" taxonomy dataset is temporarily unavailable`);
  }

  const entries = built.shardsById.get(cleanShard);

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
    headers: { ...SITEMAP_XML_RESPONSE_HEADERS },
  });
}
