import { NextResponse } from 'next/server';
import { getSitemapTaxonomyByMedium } from '@/lib/data/firestore-reader';
import { buildSitemapShards, renderSitemapIndexXml } from '@/lib/seo/sitemap';

export const revalidate = 900;

export async function GET() {
  const [enTax, hiTax] = await Promise.all([
    getSitemapTaxonomyByMedium('en'),
    getSitemapTaxonomyByMedium('hi'),
  ]);

  const { manifest } = buildSitemapShards(enTax, hiTax);
  const xml = renderSitemapIndexXml(manifest);

  return new NextResponse(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'X-Robots-Tag': 'noindex, follow',
      'Cache-Control': 'public, max-age=0, s-maxage=900, must-revalidate',
    },
  });
}
