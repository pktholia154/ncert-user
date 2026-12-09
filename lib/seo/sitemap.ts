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
  getSiteBaseUrl,
} from '@/lib/seo/structured-data';

/**
 * Hard per-shard URL cap (well below Google's 50,000 URL / 50 MB limit)
 * for fast edge streaming, clean GSC per-shard index diagnostics, and zero truncation.
 */
export const SITEMAP_SHARD_LIMIT = 5000;

const CANONICAL_MODULES: readonly ModuleSlug[] = [
  'overview',
  'notes',
  'solutions',
  'important-questions',
  'quiz',
];

const MODULE_ALIAS_LOOKUP: Record<string, ModuleSlug> = {
  overview: 'overview',
  notes: 'notes',
  'revision-notes': 'notes',
  solutions: 'solutions',
  'ncert-solutions': 'solutions',
  'important-questions': 'important-questions',
  quiz: 'quiz',
  'mcq-quiz': 'quiz',
};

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

/**
 * Normalizes an ISO-8601 timestamp string to a valid UTC ISO string.
 * Returns null if invalid so callers never fabricate artificial `new Date()` timestamps.
 */
export function normalizeIsoTimestamp(raw: string | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}

/**
 * Computes the exact chronological maximum ISO-8601 timestamp across a list of entries.
 */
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

function resolvePublishedModules(chapter: ChapterSummaryDTO): ModuleSlug[] {
  if (!Array.isArray(chapter.availableModules) || chapter.availableModules.length === 0) {
    return [...CANONICAL_MODULES];
  }
  const availableSet = new Set<ModuleSlug>(['overview']);
  for (const raw of chapter.availableModules) {
    const mapped = MODULE_ALIAS_LOOKUP[String(raw).toLowerCase()];
    if (mapped) availableSet.add(mapped);
  }
  return CANONICAL_MODULES.filter((mod) => availableSet.has(mod));
}

function buildLookupIndex(taxonomy: TaxonomyDTO) {
  const hasHome = taxonomy.classes.length > 0;
  const classSlugs = new Set<string>();
  const bookKeys = new Set<string>();
  const chapterModules = new Map<string, Set<ModuleSlug>>();

  for (const cls of taxonomy.classes) {
    if (cls.books.length === 0) continue;
    classSlugs.add(cls.slug);
    for (const book of cls.books) {
      if (book.chapters.length === 0) continue;
      bookKeys.add(`${cls.slug}/${book.slug}`);
      for (const ch of book.chapters) {
        const key = `${cls.slug}/${book.slug}/${ch.chapterSlug}`;
        chapterModules.set(key, new Set(resolvePublishedModules(ch)));
      }
    }
  }

  return { hasHome, classSlugs, bookKeys, chapterModules };
}

function buildReciprocalAlternates(
  baseUrl: string,
  suffix: string,
  hasCounterpart: boolean,
): Array<{ hreflang: string; href: string }> | undefined {
  if (!hasCounterpart) return undefined;
  return [
    { hreflang: 'en', href: `${baseUrl}/en${suffix}` },
    { hreflang: 'hi', href: `${baseUrl}/hi${suffix}` },
    { hreflang: 'x-default', href: `${baseUrl}/en${suffix}` },
  ];
}

function pushChunkedShards(
  baseId: string,
  entries: SitemapUrlEntry[],
  baseUrl: string,
  maxPerShard: number,
  manifest: SitemapShardManifestItem[],
  shardsById: Map<string, SitemapUrlEntry[]>,
) {
  if (entries.length === 0) return;

  const safeLimit = Math.max(1, Math.min(50000, Math.floor(maxPerShard)));
  const totalPages = Math.ceil(entries.length / safeLimit);

  for (let page = 0; page < totalPages; page++) {
    const slice = entries.slice(page * safeLimit, (page + 1) * safeLimit);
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
  otherLookup: ReturnType<typeof buildLookupIndex>,
  baseUrl: string,
): SitemapUrlEntry[] {
  const medium: MediumId = taxonomy.medium;
  const entries: SitemapUrlEntry[] = [];

  if (taxonomy.classes.length === 0) return entries;

  const homeLastmod =
    normalizeIsoTimestamp(taxonomy.updatedAt) ??
    computeMaxIsoTimestamp(taxonomy.classes.map((c) => c.updatedAt));

  entries.push({
    loc: `${baseUrl}/${medium}`,
    lastmod: homeLastmod,
    alternates: buildReciprocalAlternates(baseUrl, '', otherLookup.hasHome),
    images: [
      {
        loc: buildOgImageUrl({
          title:
            medium === 'hi'
              ? `NCERT नोट्स, हल और MCQ क्विज़ (${taxonomy.nativeLabel})`
              : `NCERT Notes, Textbook Solutions & MCQ Quizzes (${taxonomy.label})`,
          badge: `NCERT+ · ${taxonomy.label}`,
        }),
      },
    ],
  });

  entries.push({
    loc: `${baseUrl}/${medium}/explore`,
    lastmod: homeLastmod,
    alternates: buildReciprocalAlternates(baseUrl, '/explore', otherLookup.hasHome),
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

    entries.push({
      loc: `${baseUrl}/${medium}/${cls.slug}`,
      lastmod: classLastmod,
      alternates: buildReciprocalAlternates(
        baseUrl,
        `/${cls.slug}`,
        otherLookup.classSlugs.has(cls.slug),
      ),
      images: [
        {
          loc: buildOgImageUrl({
            title: `NCERT ${cls.name} Books, Notes & Solutions`,
            badge: `${cls.name} · ${taxonomy.label}`,
          }),
        },
      ],
    });

    for (const book of cls.books) {
      if (book.chapters.length === 0) continue;
      const bookLastmod =
        normalizeIsoTimestamp(book.updatedAt) ??
        computeMaxIsoTimestamp(book.chapters.map((ch) => ch.updatedAt));

      entries.push({
        loc: `${baseUrl}/${medium}/${cls.slug}/${book.slug}`,
        lastmod: bookLastmod,
        alternates: buildReciprocalAlternates(
          baseUrl,
          `/${cls.slug}/${book.slug}`,
          otherLookup.bookKeys.has(`${cls.slug}/${book.slug}`),
        ),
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
  otherLookup: ReturnType<typeof buildLookupIndex>,
  baseUrl: string,
): SitemapUrlEntry[] {
  const entries: SitemapUrlEntry[] = [];

  for (const book of cls.books) {
    for (const ch of book.chapters) {
      const chapterKey = `${cls.slug}/${book.slug}/${ch.chapterSlug}`;
      const otherMods = otherLookup.chapterModules.get(chapterKey);
      const publishedModules = resolvePublishedModules(ch);
      const chLastmod =
        normalizeIsoTimestamp(ch.updatedAt) ??
        normalizeIsoTimestamp(book.updatedAt) ??
        normalizeIsoTimestamp(cls.updatedAt) ??
        '2026-01-01T00:00:00.000Z';

      for (const mod of publishedModules) {
        const suffix = `/${cls.slug}/${book.slug}/${ch.chapterSlug}/${mod}`;
        const moduleLabel = formatModuleLabel(mod);
        entries.push({
          loc: `${baseUrl}/${medium}${suffix}`,
          lastmod: chLastmod,
          alternates: buildReciprocalAlternates(
            baseUrl,
            suffix,
            Boolean(otherMods?.has(mod)),
          ),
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
 * Builds a complete, semantically organized, capacity-bounded sitemap architecture
 * ready for tens of thousands of curriculum pages:
 * - `{medium}-hubs.xml` (medium home, class hubs, textbook hubs — auto-paginated if > limit)
 * - `{medium}-{classSlug}.xml` (all published chapter modules per class — auto-paginated `-1`, `-2`, ... if > limit)
 * Empty mediums/classes are omitted cleanly so GSC never sees 0-URL shards.
 */
export function buildSitemapShards(
  enTax: TaxonomyDTO,
  hiTax: TaxonomyDTO,
  maxPerShard = SITEMAP_SHARD_LIMIT,
): BuiltSitemapBundle {
  const baseUrl = getSiteBaseUrl();
  const enLookup = buildLookupIndex(enTax);
  const hiLookup = buildLookupIndex(hiTax);

  const manifest: SitemapShardManifestItem[] = [];
  const shardsById = new Map<string, SitemapUrlEntry[]>();

  const pairs: Array<{ tax: TaxonomyDTO; otherLookup: ReturnType<typeof buildLookupIndex> }> = [
    { tax: enTax, otherLookup: hiLookup },
    { tax: hiTax, otherLookup: enLookup },
  ];

  for (const { tax, otherLookup } of pairs) {
    if (tax.classes.length === 0) continue;

    // 1. Structural Hubs Shard (`en-hubs.xml`, `hi-hubs.xml`)
    const hubEntries = buildHubEntriesForMedium(tax, otherLookup, baseUrl);
    pushChunkedShards(`${tax.medium}-hubs`, hubEntries, baseUrl, maxPerShard, manifest, shardsById);

    // 2. Per-Class Chapter Module Shards (`en-class-6.xml`, `en-class-10-1.xml`, ...)
    const sortedClasses = [...tax.classes].sort((a, b) => a.gradeNumber - b.gradeNumber);
    for (const cls of sortedClasses) {
      const classEntries = buildClassChapterEntries(tax.medium, cls, otherLookup, baseUrl);
      pushChunkedShards(
        `${tax.medium}-${cls.slug}`,
        classEntries,
        baseUrl,
        maxPerShard,
        manifest,
        shardsById,
      );
    }
  }

  const totalUrls = manifest.reduce((sum, item) => sum + item.urlCount, 0);
  return { manifest, shardsById, totalUrls };
}

/**
 * Serializes a clean, GSC-compliant `<sitemapindex>` XML document.
 */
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

/**
 * Serializes a clean, GSC-compliant `<urlset>` XML document:
 * - Includes `<lastmod>` (accurate substantive content timestamp)
 * - Includes `<image:image><image:loc>` for visual/Discover/AI card discovery
 * - Includes reciprocal `<xhtml:link rel="alternate" hreflang="...">` only when verified
 * - Omits deprecated `<priority>`, `<changefreq>`, `<image:title>`, and `<image:caption>`
 */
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
