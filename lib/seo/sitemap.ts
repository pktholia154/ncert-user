import {
  DEFAULT_LANG,
  NIL_MEDIUM,
  SUPPORTED_MEDIUMS,
  buildBookUrl,
  buildChapterUrl,
  buildClassUrl,
  buildExploreUrl,
  buildHomeUrl,
  resolvePublishedModules,
} from '@/lib/i18n/languages';
import type { SitemapTaxonomyBundle } from '@/lib/data/firestore-reader';
import type {
  ChapterSummaryDTO,
  ClassDTO,
  MediumId,
  ModuleSlug,
  SitemapShardManifestItem,
  SitemapUrlEntry,
  TaxonomyDTO,
} from '@/lib/types/curriculum';
import {
  buildOgImageUrl,
  formatModuleLabel,
  getCanonicalUrl,
  getSiteBaseUrl,
} from '@/lib/seo/structured-data';

/**
 * Hard per-shard URL cap (well below Google's 50,000 URL / 50 MB limit)
 * for fast edge streaming, clean GSC per-shard index diagnostics, and zero truncation.
 */
export const SITEMAP_SHARD_LIMIT = 5000;

export interface BuiltSitemapBundle {
  manifest: SitemapShardManifestItem[];
  shardsById: Map<string, SitemapUrlEntry[]>;
  totalUrls: number;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function normalizeIsoTimestamp(raw: string | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}

export function computeMaxIsoTimestamp(dates: Array<string | undefined>): string {
  let maxMs = -1;
  let maxIso = '';
  for (const raw of dates) {
    if (!raw) continue;
    const ms = Date.parse(raw);
    if (!Number.isNaN(ms) && ms > maxMs) {
      maxMs = ms;
      maxIso = new Date(ms).toISOString();
    }
  }
  return maxIso || '2026-01-01T00:00:00.000Z';
}

function getBookCrossMediumKey(classSlug: string, book: { bookCode?: string; slug: string }): string {
  const identity = (book.bookCode || book.slug).trim().toLowerCase();
  return `${classSlug.toLowerCase()}::${identity}`;
}

interface CrossMediumIndex {
  homeMediums: MediumId[];
  classMediums: Map<string, Set<MediumId>>;
  /** key: `${classSlug}::${bookCode || slug}` -> Map<MediumId, absoluteUrl> */
  bookUrls: Map<string, Map<MediumId, string>>;
  /** key: `${conceptKey}::${moduleSlug}` -> Map<MediumId, absoluteUrl> */
  chapterConceptUrls: Map<string, Map<MediumId, string>>;
}

function buildCrossMediumIndex(bundle: SitemapTaxonomyBundle): CrossMediumIndex {
  const homeMediums: MediumId[] = [];
  const classMediums = new Map<string, Set<MediumId>>();
  const bookUrls = new Map<string, Map<MediumId, string>>();
  const chapterConceptUrls = new Map<string, Map<MediumId, string>>();

  for (const m of bundle.publishedMediums) {
    const tax = bundle.byMedium.get(m);
    if (!tax || tax.classes.length === 0) continue;
    homeMediums.push(m);

    for (const cls of tax.classes) {
      if (cls.books.length === 0) continue;
      if (!classMediums.has(cls.slug)) classMediums.set(cls.slug, new Set());
      classMediums.get(cls.slug)!.add(m);

      for (const book of cls.books) {
        if (book.medium === NIL_MEDIUM || book.chapters.length === 0) continue;
        const bk = getBookCrossMediumKey(cls.slug, book);
        if (!bookUrls.has(bk)) bookUrls.set(bk, new Map());
        bookUrls.get(bk)!.set(m, getCanonicalUrl(buildBookUrl(cls.slug, book.slug, m)));

        for (const ch of book.chapters) {
          if (ch.medium === NIL_MEDIUM) continue;
          const mods = resolvePublishedModules(ch.availableModules);
          for (const mod of mods) {
            const key = `${ch.conceptKey}::${mod}`;
            if (!chapterConceptUrls.has(key)) chapterConceptUrls.set(key, new Map());
            chapterConceptUrls
              .get(key)!
              .set(m, getCanonicalUrl(buildChapterUrl(cls.slug, book.slug, ch.chapterSlug, mod, m)));
          }
        }
      }
    }
  }

  return { homeMediums, classMediums, bookUrls, chapterConceptUrls };
}

function formatAlternatesFromMap(
  urlByMedium: Map<MediumId, string>,
): Array<{ hreflang: string; href: string }> | undefined {
  if (urlByMedium.size <= 1) return undefined;

  const ordered = SUPPORTED_MEDIUMS.filter((m) => urlByMedium.has(m));
  if (ordered.length <= 1) return undefined;

  const list: Array<{ hreflang: string; href: string }> = ordered.map((m) => ({
    hreflang: m,
    href: urlByMedium.get(m)!,
  }));

  const defaultMedium = ordered.includes(DEFAULT_LANG) ? DEFAULT_LANG : ordered[0];
  list.push({
    hreflang: 'x-default',
    href: urlByMedium.get(defaultMedium)!,
  });
  return list;
}

function pushChunkedShards(
  baseId: string,
  entries: SitemapUrlEntry[],
  baseUrl: string,
  maxPerShard: number,
  seenLocs: Set<string>,
  manifest: SitemapShardManifestItem[],
  shardsById: Map<string, SitemapUrlEntry[]>,
) {
  const deduped: SitemapUrlEntry[] = [];
  for (const entry of entries) {
    if (seenLocs.has(entry.loc)) continue;
    seenLocs.add(entry.loc);
    deduped.push(entry);
  }
  if (deduped.length === 0) return;

  const safeLimit = Math.max(1, Math.min(50000, Math.floor(maxPerShard)));
  const totalPages = Math.ceil(deduped.length / safeLimit);

  for (let page = 0; page < totalPages; page++) {
    const slice = deduped.slice(page * safeLimit, (page + 1) * safeLimit);
    const id = totalPages === 1 ? baseId : `${baseId}-${page + 1}`;
    const filename = `${id}.xml`;
    const lastmod = computeMaxIsoTimestamp(slice.map((e) => e.lastmod));

    manifest.push({
      id,
      filename,
      loc: `${baseUrl}/sitemaps/${filename}`,
      lastmod,
      urlCount: slice.length,
    });
    shardsById.set(id, slice);
  }
}

function buildHubEntriesForMedium(
  taxonomy: TaxonomyDTO,
  index: CrossMediumIndex,
): SitemapUrlEntry[] {
  const medium = taxonomy.medium;
  const entries: SitemapUrlEntry[] = [];
  if (taxonomy.classes.length === 0) return entries;

  const homeLastmod =
    normalizeIsoTimestamp(taxonomy.updatedAt) ??
    computeMaxIsoTimestamp(taxonomy.classes.map((c) => c.updatedAt));

  // 1. Medium Home Hub (`/` for en, `/hi` for hi, `/ta` for ta, ...)
  const homeAlts = new Map<MediumId, string>();
  for (const m of index.homeMediums) {
    homeAlts.set(m, getCanonicalUrl(buildHomeUrl(m)));
  }
  entries.push({
    loc: getCanonicalUrl(buildHomeUrl(medium)),
    lastmod: homeLastmod,
    alternates: formatAlternatesFromMap(homeAlts),
    images: [
      {
        loc: buildOgImageUrl({
          title:
            medium === 'hi'
              ? `NCERT नोट्स, हल और MCQ क्विज़ (${taxonomy.nativeLabel})`
              : `NCERT Notes, Textbook Solutions & MCQ Quizzes (${taxonomy.label})`,
          badge: `NCERT/CBSE · ${taxonomy.label}`,
        }),
      },
    ],
  });

  // 2. Medium Explore Hub (`/explore` for en, `/hi/explore` for hi, ...)
  const exploreAlts = new Map<MediumId, string>();
  for (const m of index.homeMediums) {
    exploreAlts.set(m, getCanonicalUrl(buildExploreUrl(m)));
  }
  entries.push({
    loc: getCanonicalUrl(buildExploreUrl(medium)),
    lastmod: homeLastmod,
    alternates: formatAlternatesFromMap(exploreAlts),
    images: [
      {
        loc: buildOgImageUrl({
          title:
            medium === 'hi'
              ? `सभी NCERT अध्याय खोजें (${taxonomy.nativeLabel})`
              : `Explore All NCERT Chapters (${taxonomy.label})`,
          badge: `Explore · ${taxonomy.label}`,
        }),
      },
    ],
  });

  const sortedClasses = [...taxonomy.classes].sort((a, b) => a.gradeNumber - b.gradeNumber);

  for (const cls of sortedClasses) {
    if (cls.books.length === 0) continue;
    const classLastmod =
      normalizeIsoTimestamp(cls.updatedAt) ??
      computeMaxIsoTimestamp(cls.books.map((b) => b.updatedAt));

    const clsAlts = new Map<MediumId, string>();
    for (const m of index.classMediums.get(cls.slug) ?? []) {
      clsAlts.set(m, getCanonicalUrl(buildClassUrl(cls.slug, m)));
    }

    entries.push({
      loc: getCanonicalUrl(buildClassUrl(cls.slug, medium)),
      lastmod: classLastmod,
      alternates: formatAlternatesFromMap(clsAlts),
      images: [
        {
          loc: buildOgImageUrl({
            title: `NCERT ${cls.name} Books, Notes & Solutions`,
            badge: `${cls.name} · ${taxonomy.label}`,
          }),
        },
      ],
    });

    // Only emit non-'nil' book hubs here; 'nil' language subjects live ONCE in `languages-hubs.xml`
    for (const book of cls.books) {
      if (book.medium === NIL_MEDIUM || book.chapters.length === 0) continue;
      const bookLastmod =
        normalizeIsoTimestamp(book.updatedAt) ??
        computeMaxIsoTimestamp(book.chapters.map((ch) => ch.updatedAt));

      const bkAlts = index.bookUrls.get(getBookCrossMediumKey(cls.slug, book));

      entries.push({
        loc: getCanonicalUrl(buildBookUrl(cls.slug, book.slug, medium)),
        lastmod: bookLastmod,
        alternates: bkAlts ? formatAlternatesFromMap(bkAlts) : undefined,
        images: [
          {
            loc: buildOgImageUrl({
              title: `${book.title} — ${cls.name}`,
              badge: `${cls.name} · ${book.subjectName}`,
            }),
          },
        ],
      });
    }
  }

  return entries;
}

function buildClassChapterEntries(
  medium: MediumId,
  cls: ClassDTO,
  index: CrossMediumIndex,
): SitemapUrlEntry[] {
  const entries: SitemapUrlEntry[] = [];

  for (const book of cls.books) {
    // Exclude 'nil' language subjects (they live once in `languages-{classSlug}.xml`)
    if (book.medium === NIL_MEDIUM) continue;

    for (const ch of book.chapters) {
      if (ch.medium === NIL_MEDIUM) continue;
      const publishedModules = resolvePublishedModules(ch.availableModules);
      const chLastmod =
        normalizeIsoTimestamp(ch.updatedAt) ??
        normalizeIsoTimestamp(book.updatedAt) ??
        normalizeIsoTimestamp(cls.updatedAt) ??
        '2026-01-01T00:00:00.000Z';

      for (const mod of publishedModules) {
        const conceptAlts = index.chapterConceptUrls.get(`${ch.conceptKey}::${mod}`);
        const moduleLabel = formatModuleLabel(mod);
        entries.push({
          loc: getCanonicalUrl(buildChapterUrl(cls.slug, book.slug, ch.chapterSlug, mod, medium)),
          lastmod: chLastmod,
          alternates: conceptAlts ? formatAlternatesFromMap(conceptAlts) : undefined,
          images: [
            {
              loc: buildOgImageUrl({
                title: `${ch.title} — ${moduleLabel}`,
                badge: `${cls.name} ${book.subjectName} · ${moduleLabel}`,
              }),
            },
          ],
        });
      }
    }
  }

  return entries;
}

function buildNilLanguageHubEntries(nilClasses: ClassDTO[]): SitemapUrlEntry[] {
  const entries: SitemapUrlEntry[] = [];
  const sorted = [...nilClasses].sort((a, b) => a.gradeNumber - b.gradeNumber);

  for (const cls of sorted) {
    for (const book of cls.books) {
      if (book.chapters.length === 0) continue;
      const bookLastmod =
        normalizeIsoTimestamp(book.updatedAt) ??
        computeMaxIsoTimestamp(book.chapters.map((ch) => ch.updatedAt));

      // Single canonical root URL, ZERO cross-medium hreflang alternates
      entries.push({
        loc: getCanonicalUrl(buildBookUrl(cls.slug, book.slug, NIL_MEDIUM)),
        lastmod: bookLastmod,
        images: [
          {
            loc: buildOgImageUrl({
              title: `${book.title} — ${cls.name}`,
              badge: `${cls.name} · ${book.subjectName}`,
            }),
          },
        ],
      });
    }
  }

  return entries;
}

function buildNilClassChapterEntries(cls: ClassDTO): SitemapUrlEntry[] {
  const entries: SitemapUrlEntry[] = [];

  for (const book of cls.books) {
    for (const ch of book.chapters) {
      const publishedModules = resolvePublishedModules(ch.availableModules);
      const chLastmod =
        normalizeIsoTimestamp(ch.updatedAt) ??
        normalizeIsoTimestamp(book.updatedAt) ??
        normalizeIsoTimestamp(cls.updatedAt) ??
        '2026-01-01T00:00:00.000Z';

      for (const mod of publishedModules) {
        const moduleLabel = formatModuleLabel(mod);
        // Single canonical root URL, ZERO cross-medium hreflang alternates
        entries.push({
          loc: getCanonicalUrl(
            buildChapterUrl(cls.slug, book.slug, ch.chapterSlug, mod, NIL_MEDIUM),
          ),
          lastmod: chLastmod,
          images: [
            {
              loc: buildOgImageUrl({
                title: `${ch.title} — ${moduleLabel}`,
                badge: `${cls.name} ${book.subjectName} · ${moduleLabel}`,
              }),
            },
          ],
        });
      }
    }
  }

  return entries;
}

/**
 * Permanent, future-proof sharded sitemap architecture:
 * - `{medium}-hubs.xml` (home, explore, class hubs, and medium-specific book hubs)
 * - `{medium}-{classSlug}.xml` (medium-specific chapter modules with conceptKey-matched reciprocal hreflang)
 * - `languages-hubs.xml` & `languages-{classSlug}.xml` (single canonical root URLs for `medium: 'nil'` language subjects — zero duplicates!)
 * Automatically scales across any number of published mediums (en, hi, ta, te, ...) and omits empty shards.
 */
export function buildSitemapShards(
  bundle: SitemapTaxonomyBundle,
  maxPerShard = SITEMAP_SHARD_LIMIT,
): BuiltSitemapBundle {
  const baseUrl = getSiteBaseUrl();
  const index = buildCrossMediumIndex(bundle);
  const seenLocs = new Set<string>();
  const manifest: SitemapShardManifestItem[] = [];
  const shardsById = new Map<string, SitemapUrlEntry[]>();

  // 1. Medium-specific hubs & chapter shards (only published mediums)
  for (const medium of bundle.publishedMediums) {
    const tax = bundle.byMedium.get(medium);
    if (!tax || tax.classes.length === 0) continue;

    const hubEntries = buildHubEntriesForMedium(tax, index);
    pushChunkedShards(
      `${medium}-hubs`,
      hubEntries,
      baseUrl,
      maxPerShard,
      seenLocs,
      manifest,
      shardsById,
    );

    const sortedClasses = [...tax.classes].sort((a, b) => a.gradeNumber - b.gradeNumber);
    for (const cls of sortedClasses) {
      const classEntries = buildClassChapterEntries(medium, cls, index);
      pushChunkedShards(
        `${medium}-${cls.slug}`,
        classEntries,
        baseUrl,
        maxPerShard,
        seenLocs,
        manifest,
        shardsById,
      );
    }
  }

  // 2. Dedicated single-canonical shards for `medium: 'nil'` language subjects (zero duplicates)
  if (bundle.nilClasses.length > 0) {
    const nilHubEntries = buildNilLanguageHubEntries(bundle.nilClasses);
    pushChunkedShards(
      'languages-hubs',
      nilHubEntries,
      baseUrl,
      maxPerShard,
      seenLocs,
      manifest,
      shardsById,
    );

    const sortedNilClasses = [...bundle.nilClasses].sort(
      (a, b) => a.gradeNumber - b.gradeNumber,
    );
    for (const cls of sortedNilClasses) {
      const nilClassEntries = buildNilClassChapterEntries(cls);
      pushChunkedShards(
        `languages-${cls.slug}`,
        nilClassEntries,
        baseUrl,
        maxPerShard,
        seenLocs,
        manifest,
        shardsById,
      );
    }
  }

  const totalUrls = manifest.reduce((sum, item) => sum + item.urlCount, 0);
  return { manifest, shardsById, totalUrls };
}

export function renderSitemapIndexXml(manifest: SitemapShardManifestItem[]): string {
  const itemsXml = manifest
    .map(
      (shard) => `  <sitemap>
    <loc>${escapeXml(shard.loc)}</loc>
    <lastmod>${escapeXml(shard.lastmod)}</lastmod>
  </sitemap>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${itemsXml}
</sitemapindex>`;
}

export function renderSitemapUrlsetXml(entries: SitemapUrlEntry[]): string {
  const hasAlternates = entries.some((e) => e.alternates && e.alternates.length > 0);
  const hasImages = entries.some((e) => e.images && e.images.length > 0);

  const namespaces = [
    'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    ...(hasAlternates ? ['xmlns:xhtml="http://www.w3.org/1999/xhtml"'] : []),
    ...(hasImages ? ['xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'] : []),
  ].join(' ');

  const urlsXml = entries
    .map((entry) => {
      const lines = [
        `    <loc>${escapeXml(entry.loc)}</loc>`,
        `    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`,
      ];

      if (entry.alternates && entry.alternates.length > 0) {
        for (const alt of entry.alternates) {
          lines.push(
            `    <xhtml:link rel="alternate" hreflang="${escapeXml(alt.hreflang)}" href="${escapeXml(alt.href)}" />`,
          );
        }
      }

      if (entry.images && entry.images.length > 0) {
        for (const img of entry.images) {
          lines.push(`    <image:image>`);
          lines.push(`      <image:loc>${escapeXml(img.loc)}</image:loc>`);
          lines.push(`    </image:image>`);
        }
      }

      return `  <url>\n${lines.join('\n')}\n  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset ${namespaces}>
${urlsXml}
</urlset>`;
}

/**
 * Shared edge-resilient response headers for `/sitemap.xml` and `/sitemaps/[shard].xml`.
 * Includes `stale-if-error=604800` on BOTH `Cache-Control` AND `CDN-Cache-Control` so
 * Fastly / Firebase Hosting CDN continues serving the last valid 200 XML to Googlebot
 * during rolling deploys, cold starts, or transient upstream blips.
 */
export const SITEMAP_XML_RESPONSE_HEADERS: Readonly<Record<string, string>> = {
  'Content-Type': 'application/xml; charset=utf-8',
  'X-Robots-Tag': 'noindex, follow',
  'Cache-Control':
    'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400, stale-if-error=604800',
  'CDN-Cache-Control':
    'public, max-age=3600, stale-while-revalidate=86400, stale-if-error=604800',
  'Cache-Tag': 'sitemaps,taxonomy',
};

let lastKnownGoodSitemapBundle: BuiltSitemapBundle | null = null;

/**
 * Resets the module-level sitemap LKG cache (used in unit tests).
 */
export function resetLastKnownGoodSitemapBundle(): void {
  lastKnownGoodSitemapBundle = null;
}

/**
 * Loads and builds the full sharded sitemap bundle, caching the most recent
 * non-empty result in process memory and falling back to it if an upstream
 * fetch transiently fails or returns empty.
 */
export async function resolveSitemapBundleWithFallback(
  loader: () => Promise<SitemapTaxonomyBundle>,
): Promise<BuiltSitemapBundle | null> {
  try {
    const bundle = await loader();
    const built = buildSitemapShards(bundle);
    if (built.manifest.length > 0) {
      lastKnownGoodSitemapBundle = built;
      return built;
    }
  } catch (err) {
    console.warn(
      '[sitemap] Live sitemap build failed; checking last-known-good fallback:',
      err instanceof Error ? err.message : String(err),
    );
  }

  return lastKnownGoodSitemapBundle;
}

