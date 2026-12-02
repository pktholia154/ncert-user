import { NextResponse } from 'next/server';
import { getTaxonomyByMedium } from '@/lib/data/firestore-reader';
import { getSiteBaseUrl } from '@/lib/seo/structured-data';

export const revalidate = 300;

export async function GET() {
  const baseUrl = getSiteBaseUrl();
  const [enTax, hiTax] = await Promise.all([
    getTaxonomyByMedium('en'),
    getTaxonomyByMedium('hi'),
  ]);

  const shards: Array<{ file: string; lastmod: string }> = [];
  if (enTax.classes.length > 0) {
    shards.push({ file: 'en.xml', lastmod: enTax.updatedAt });
  }
  if (hiTax.classes.length > 0) {
    shards.push({ file: 'hi.xml', lastmod: hiTax.updatedAt });
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${shards
  .map(
    (shard) => `  <sitemap>
    <loc>${baseUrl}/sitemaps/${shard.file}</loc>
    <lastmod>${shard.lastmod}</lastmod>
  </sitemap>`,
  )
  .join('\n')}
</sitemapindex>`;

  return new NextResponse(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
