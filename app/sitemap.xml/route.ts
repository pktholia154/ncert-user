import { NextResponse } from 'next/server';
import { getAllSitemapTaxonomyData } from '@/lib/data/firestore-reader';
import {
  SITEMAP_XML_RESPONSE_HEADERS,
  renderSitemapIndexXml,
  resolveSitemapBundleWithFallback,
} from '@/lib/seo/sitemap';

export const revalidate = 3600;

export async function GET() {
  const built = await resolveSitemapBundleWithFallback(getAllSitemapTaxonomyData);

  // Throw rather than returning a 503 response so Next.js ISR preserves and serves
  // the last successfully generated 200 OK sitemap index during transient upstream outages,
  // and `next build` fails loudly rather than baking an empty/broken sitemap.
  if (!built || built.manifest.length === 0) {
    throw new Error('Sitemap taxonomy dataset is temporarily unavailable');
  }

  const xml = renderSitemapIndexXml(built.manifest);

  return new NextResponse(xml, {
    status: 200,
    headers: { ...SITEMAP_XML_RESPONSE_HEADERS },
  });
}
