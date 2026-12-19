import {
  DEFAULT_LANG,
  LANGUAGE_META,
  SUPPORTED_MEDIUMS,
  buildBookUrl,
  buildChapterUrl,
  buildClassUrl,
  buildExploreUrl,
  buildHomeUrl,
} from '@/lib/i18n/languages';
import type {
  BookDTO,
  ChapterFullDTO,
  ClassDTO,
  MediumId,
  ModuleSlug,
  TaxonomyDTO,
} from '@/lib/types/curriculum';

export const SITE_NAME = 'NCERT/CBSE';
export const SITE_BRAND_MARK = 'NCERT-ED';
export const SITE_LOGO_PATH = '/pwa-512x512.png';
export const DEFAULT_SITE_URL = 'https://ncert-ed.com';

const EPHEMERAL_ORIGIN_PATTERN =
  /(\.run\.app|\.web\.app|\.firebaseapp\.com|localhost|127\.0\.0\.1)(:\d+)?$/i;

export function getSiteBaseUrl(): string {
  const candidates = [process.env.NEXT_PUBLIC_SITE_URL, process.env.APP_URL];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      const parsed = new URL(candidate);
      if (!EPHEMERAL_ORIGIN_PATTERN.test(parsed.host)) {
        return `${parsed.protocol}//${parsed.host}`.replace(/\/+$/, '');
      }
    } catch {
      // Ignore malformed env var
    }
  }
  return DEFAULT_SITE_URL;
}

/**
 * Permanent canonical URL builder:
 * - Root `'/'` resolves to `https://ncert-ed.com/` (English default, zero `/en` prefix).
 * - Non-root paths strip trailing slashes (`https://ncert-ed.com/class-10`, `https://ncert-ed.com/hi/class-10`).
 */
export function getCanonicalUrl(pathname: string): string {
  const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const normalized = cleanPath === '/' ? '/' : cleanPath.replace(/\/+$/, '');
  return `${getSiteBaseUrl()}${normalized}`;
}

/**
 * Builds absolute `hreflang` alternate map from a suffix shared across mediums.
 * Uses permanent root URLs for `'en'` and `/${lang}` prefixes for regional mediums.
 */
export function getHreflangAlternates(
  pathWithoutMedium: string,
  availableMediums: readonly MediumId[] = ['en'],
): Record<string, string> {
  const cleanSuffix = pathWithoutMedium
    ? pathWithoutMedium.startsWith('/')
      ? pathWithoutMedium.replace(/\/+$/, '')
      : `/${pathWithoutMedium.replace(/\/+$/, '')}`
    : '';

  const pathMap: Partial<Record<MediumId, string>> = {};
  for (const m of availableMediums) {
    pathMap[m] =
      m === DEFAULT_LANG ? cleanSuffix || '/' : `/${m}${cleanSuffix}`;
  }

  return buildHreflangAlternatesFromMap(pathMap);
}

/**
 * Builds absolute `hreflang` alternates from an explicit per-medium pathname map
 * (supports `conceptKey`-matched chapters with translated slugs across languages).
 * Returns `{}` for language-agnostic (`'nil'`) subjects with no cross-medium alternates.
 */
export function buildHreflangAlternatesFromMap(
  pathMap: Partial<Record<MediumId, string>>,
): Record<string, string> {
  const orderedMediums = SUPPORTED_MEDIUMS.filter((m) => Boolean(pathMap[m]));
  if (orderedMediums.length === 0) return {};

  const alternates: Record<string, string> = {};
  for (const m of orderedMediums) {
    const p = pathMap[m]!;
    alternates[m] = getCanonicalUrl(p);
  }

  const defaultMedium: MediumId = orderedMediums.includes(DEFAULT_LANG)
    ? DEFAULT_LANG
    : orderedMediums[0];
  alternates['x-default'] = getCanonicalUrl(pathMap[defaultMedium]!);

  return alternates;
}

/**
 * Builds an absolute, crawlable OpenGraph/Twitter image URL (`/og` — outside `/api/`).
 */
export function buildOgImageUrl(params: {
  title: string;
  subtitle?: string;
  badge?: string;
}): string {
  const base = getSiteBaseUrl();
  const search = new URLSearchParams();
  search.set('title', stripMarkdown(params.title).slice(0, 96));
  if (params.subtitle) {
    search.set('subtitle', stripMarkdown(params.subtitle).slice(0, 120));
  }
  if (params.badge) {
    search.set('badge', stripMarkdown(params.badge).slice(0, 48));
  }
  return `${base}/og?${search.toString()}`;
}

/**
 * Strips Markdown emphasis (`*`, `**`, `_`), code backticks, inline links,
 * and LaTeX `$` delimiters to produce clean plain text for JSON-LD and meta tags.
 */
export function stripMarkdown(value: string): string {
  return value
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/\\ce\{([^}]+)\}/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/(^|\s)_([^_]+)_(?=\s|$|[.,;:!?])/g, '$1$2')
    .replace(/[*`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const DANGLING_END_WORDS = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'by',
  'for',
  'from',
  'in',
  'including',
  'of',
  'on',
  'or',
  'plus',
  'the',
  'to',
  'with',
]);

const DANGLING_TAIL_MODIFIERS = new Set([
  'additional',
  'all',
  'detailed',
  'extended',
  'extra',
  'interactive',
  'key',
  'more',
  'other',
  'tiered',
  'various',
]);

export function sanitizeMetaTitle(
  rawTitle: string | undefined,
  fallbackTitle: string,
  options?: { className?: string; maxLength?: number },
): string {
  const maxLength = options?.maxLength ?? 68;
  const className = options?.className ? stripMarkdown(options.className) : '';
  let text = stripMarkdown(rawTitle || '') || stripMarkdown(fallbackTitle);

  if (!text) return SITE_NAME;

  const lastOpen = text.lastIndexOf('(');
  const lastClose = text.lastIndexOf(')');
  if (lastOpen > lastClose) {
    const prefix = text
      .slice(0, lastOpen)
      .replace(/[\s\-–—:,;]+$/, '')
      .trim();
    const tail = text.slice(lastOpen + 1).trim();

    if (className && tail.length > 0 && className.toLowerCase().startsWith(tail.toLowerCase())) {
      text = `${prefix} (${className})`;
    } else if (
      tail.length >= 3 &&
      /[A-Za-z0-9]$/.test(tail) &&
      !DANGLING_END_WORDS.has(tail.toLowerCase()) &&
      tail.toLowerCase() !== 'class'
    ) {
      text = `${prefix} (${tail})`;
    } else if (className && !prefix.toLowerCase().includes(className.toLowerCase())) {
      text = `${prefix} (${className})`;
    } else {
      text = prefix || stripMarkdown(fallbackTitle);
    }
  }

  const openCount = (text.match(/\(/g) || []).length;
  const closeCount = (text.match(/\)/g) || []).length;
  if (closeCount > openCount) {
    text = text.replace(/\)+$/, '').trim();
  }
  const openBracket = text.lastIndexOf('[');
  const closeBracket = text.lastIndexOf(']');
  if (openBracket > closeBracket) {
    text = text.slice(0, openBracket).replace(/[\s\-–—:,;]+$/, '').trim();
  }

  text = text.replace(/[\s\-–—:,;]+$/, '').trim();

  if (text.length > maxLength) {
    const colonIdx = text.indexOf(':');
    const parenMatch = text.match(/\(([^()]+)\)$/);
    if (colonIdx > 10 && parenMatch) {
      const compact = `${text.slice(0, colonIdx).trim()} ${parenMatch[0]}`;
      if (compact.length >= 24 && compact.length <= maxLength) {
        return compact;
      }
    }
    const cut = text.slice(0, maxLength);
    const lastSpace = cut.lastIndexOf(' ');
    let trimmed = (lastSpace > 24 ? cut.slice(0, lastSpace) : cut)
      .replace(/[\s\-–—:,;(]+$/, '')
      .trim();
    if (trimmed.lastIndexOf('(') > trimmed.lastIndexOf(')')) {
      trimmed = trimmed.slice(0, trimmed.lastIndexOf('(')).replace(/[\s\-–—:,;]+$/, '').trim();
    }
    text = trimmed || stripMarkdown(fallbackTitle);
  }

  return text || stripMarkdown(fallbackTitle);
}

export function sanitizeMetaDescription(
  rawDescription: string | undefined,
  fallbackDescription: string,
  maxLength = 158,
): string {
  let text = stripMarkdown(rawDescription || '') || stripMarkdown(fallbackDescription);
  if (!text) return '';

  if (!/[.!?।]$/.test(text)) {
    const words = text.split(/\s+/);
    const lastWord = words[words.length - 1]?.toLowerCase().replace(/[^a-z]/g, '') ?? '';
    const prevWord = words[words.length - 2]?.toLowerCase().replace(/[^a-z]/g, '') ?? '';

    if (
      DANGLING_END_WORDS.has(lastWord) ||
      (DANGLING_TAIL_MODIFIERS.has(lastWord) &&
        (prevWord === 'and' || prevWord === 'or' || prevWord === 'with' || prevWord === 'plus'))
    ) {
      const lastComma = text.lastIndexOf(',');
      if (lastComma > 60) {
        text = text.slice(0, lastComma).trim();
      } else {
        while (words.length > 4) {
          const w = words[words.length - 1].toLowerCase().replace(/[^a-z]/g, '');
          if (DANGLING_END_WORDS.has(w) || DANGLING_TAIL_MODIFIERS.has(w)) {
            words.pop();
          } else {
            break;
          }
        }
        text = words.join(' ').replace(/[,;:\-–—]+$/, '').trim();
      }
    } else {
      const lastComma = text.lastIndexOf(',');
      if (lastComma > 60) {
        const afterComma = text.slice(lastComma + 1).trim();
        if (afterComma && !/^(and|or)\b/i.test(afterComma) && text.length + 5 <= maxLength) {
          text = `${text.slice(0, lastComma)}, and ${afterComma}`;
        }
      }
    }

    text = `${text.replace(/[,;:\-–—\s]+$/, '')}.`;
  }

  if (text.length > maxLength) {
    const withinLimit = text.slice(0, maxLength);
    const sentenceEnd = Math.max(
      withinLimit.lastIndexOf('. '),
      withinLimit.lastIndexOf('! '),
      withinLimit.lastIndexOf('? '),
      withinLimit.lastIndexOf('। '),
    );
    if (sentenceEnd >= 75) {
      text = withinLimit.slice(0, sentenceEnd + 1).trim();
    } else {
      const cut = text.slice(0, maxLength - 1);
      const lastSpace = cut.lastIndexOf(' ');
      const words = (lastSpace > 60 ? cut.slice(0, lastSpace) : cut).split(/\s+/);
      while (words.length > 4) {
        const tail = words[words.length - 1].toLowerCase().replace(/[^a-z]/g, '');
        if (DANGLING_END_WORDS.has(tail) || DANGLING_TAIL_MODIFIERS.has(tail)) {
          words.pop();
        } else {
          break;
        }
      }
      text = `${words.join(' ').replace(/[,;:\-–—.\s]+$/, '')}.`;
    }
  }

  return text;
}

/**
 * Converts a BCP-47 locale tag (`en-IN`, `hi-IN`) into Open Graph `og:locale` format (`en_IN`, `hi_IN`).
 */
export function formatOgLocale(locale: string): string {
  return locale.replace(/-/g, '_');
}

/**
 * Normalizes a date string into strict ISO-8601 with UTC timezone offset (`Z`),
 * omitting invalid timestamps so Schema.org and Open Graph never emit malformed dates.
 */
export function normalizeSchemaDate(raw: string | undefined): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return undefined;
  return new Date(parsed).toISOString();
}

/**
 * Escapes `<` as `\u003c` to prevent script-tag breakout in inline JSON-LD.
 */
export function serializeJsonLd(graph: Record<string, unknown>): string {
  return JSON.stringify(graph).replace(/</g, '\\u003c');
}

export interface BreadcrumbItem {
  name: string;
  href: string;
}

export function buildBaseGraphNodes(
  breadcrumbs: BreadcrumbItem[],
  canonicalUrl: string,
  publishedMediums: readonly MediumId[] = ['en'],
) {
  const baseUrl = getSiteBaseUrl();
  const orgId = `${baseUrl}/#organization`;
  const siteId = `${baseUrl}/#website`;
  const logoId = `${baseUrl}/#logo`;
  const languages = Array.from(
    new Set(publishedMediums.map((m) => LANGUAGE_META[m]?.locale || 'en-IN')),
  );

  // Google Breadcrumb guidelines require at least 2 ListItems for a valid BreadcrumbList trail.
  // Single-item trails (e.g., Home page) must omit BreadcrumbList to avoid GSC rich-result warnings.
  const hasValidBreadcrumb = breadcrumbs.length >= 2;
  const breadcrumbId = hasValidBreadcrumb ? `${canonicalUrl}#breadcrumb` : undefined;

  const nodes: Array<Record<string, unknown>> = [
    {
      '@type': 'Organization',
      '@id': orgId,
      name: SITE_NAME,
      alternateName: SITE_BRAND_MARK,
      url: baseUrl,
      logo: {
        '@type': 'ImageObject',
        '@id': logoId,
        url: `${baseUrl}${SITE_LOGO_PATH}`,
        contentUrl: `${baseUrl}${SITE_LOGO_PATH}`,
        width: 512,
        height: 512,
        caption: `${SITE_NAME} (${SITE_BRAND_MARK})`,
      },
      image: { '@id': logoId },
    },
    {
      '@type': 'WebSite',
      '@id': siteId,
      url: baseUrl,
      name: SITE_NAME,
      alternateName: SITE_BRAND_MARK,
      publisher: { '@id': orgId },
      inLanguage: languages.length === 1 ? languages[0] : languages,
    },
  ];

  if (hasValidBreadcrumb && breadcrumbId) {
    nodes.push({
      '@type': 'BreadcrumbList',
      '@id': breadcrumbId,
      itemListElement: breadcrumbs.map((crumb, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: stripMarkdown(crumb.name),
        item: getCanonicalUrl(crumb.href),
      })),
    });
  }

  return {
    orgId,
    siteId,
    breadcrumbId,
    nodes,
  };
}

export function buildHomeJsonLd(
  taxonomy: TaxonomyDTO,
  breadcrumbs: BreadcrumbItem[],
  publishedMediums: readonly MediumId[] = [taxonomy.medium],
) {
  const canonicalUrl = getCanonicalUrl(buildHomeUrl(taxonomy.medium));
  const { orgId, siteId, breadcrumbId, nodes } = buildBaseGraphNodes(
    breadcrumbs,
    canonicalUrl,
    publishedMediums,
  );
  const dateModified = normalizeSchemaDate(taxonomy.updatedAt);
  const pageTitle = `${SITE_NAME} — ${taxonomy.label} Curriculum Hub`;
  const listDescription = `Complete NCERT syllabus hub for ${taxonomy.classes.length} ${taxonomy.classes.length === 1 ? 'class' : 'classes'} with ${taxonomy.stats.chapters} ${taxonomy.stats.chapters === 1 ? 'chapter' : 'chapters'}.`;
  const ogImageUrl = buildOgImageUrl({
    title: pageTitle,
    badge: `${SITE_NAME} · ${taxonomy.label}`,
  });

  return {
    '@context': 'https://schema.org',
    '@graph': [
      ...nodes,
      {
        '@type': 'ItemList',
        '@id': `${canonicalUrl}#classes`,
        name: `NCERT Classes (${taxonomy.label})`,
        description: listDescription,
        numberOfItems: taxonomy.classes.length,
        itemListElement: taxonomy.classes.map((cls, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          url: getCanonicalUrl(buildClassUrl(cls.slug, taxonomy.medium)),
          name: stripMarkdown(cls.name),
        })),
      },
      {
        '@type': 'WebPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: pageTitle,
        description: listDescription,
        inLanguage: taxonomy.locale,
        ...(dateModified ? { dateModified } : {}),
        isPartOf: { '@id': siteId },
        publisher: { '@id': orgId },
        primaryImageOfPage: {
          '@type': 'ImageObject',
          url: ogImageUrl,
          width: 1200,
          height: 630,
        },
        mainEntity: { '@id': `${canonicalUrl}#classes` },
        ...(breadcrumbId ? { breadcrumb: { '@id': breadcrumbId } } : {}),
      },
    ],
  };
}

export function buildExploreJsonLd(
  taxonomy: TaxonomyDTO,
  chapters: Array<{
    classSlug: string;
    subjectSlug: string;
    chapterSlug: string;
    title: string;
    number: number;
    medium?: ChapterFullDTO['medium'];
  }>,
  breadcrumbs: BreadcrumbItem[],
  publishedMediums: readonly MediumId[] = [taxonomy.medium],
) {
  const canonicalUrl = getCanonicalUrl(buildExploreUrl(taxonomy.medium));
  const { orgId, siteId, breadcrumbId, nodes } = buildBaseGraphNodes(
    breadcrumbs,
    canonicalUrl,
    publishedMediums,
  );
  const dateModified = normalizeSchemaDate(taxonomy.updatedAt);
  const pageTitle = `Explore All NCERT Chapters (${taxonomy.label})`;
  const description = `Complete searchable index of ${chapters.length} published NCERT chapters across ${taxonomy.stats.classes} classes.`;
  const ogImageUrl = buildOgImageUrl({
    title: pageTitle,
    badge: `Explore · ${taxonomy.label}`,
  });

  return {
    '@context': 'https://schema.org',
    '@graph': [
      ...nodes,
      {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#collection`,
        url: canonicalUrl,
        name: pageTitle,
        description,
        inLanguage: taxonomy.locale,
        ...(dateModified ? { dateModified } : {}),
        isPartOf: { '@id': siteId },
        publisher: { '@id': orgId },
        primaryImageOfPage: {
          '@type': 'ImageObject',
          url: ogImageUrl,
          width: 1200,
          height: 630,
        },
        mainEntity: { '@id': `${canonicalUrl}#chapters` },
        ...(breadcrumbId ? { breadcrumb: { '@id': breadcrumbId } } : {}),
      },
      {
        '@type': 'ItemList',
        '@id': `${canonicalUrl}#chapters`,
        name: `Published NCERT Chapters (${taxonomy.label})`,
        numberOfItems: chapters.length,
        itemListElement: chapters.slice(0, 100).map((ch, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: `Chapter ${ch.number}: ${stripMarkdown(ch.title)}`,
          url: getCanonicalUrl(
            buildChapterUrl(
              ch.classSlug,
              ch.subjectSlug,
              ch.chapterSlug,
              'overview',
              ch.medium ?? taxonomy.medium,
            ),
          ),
        })),
      },
    ],
  };
}

export function buildClassJsonLd(
  medium: MediumId,
  locale: string,
  cls: ClassDTO,
  breadcrumbs: BreadcrumbItem[],
  publishedMediums: readonly MediumId[] = [medium],
) {
  const canonicalUrl = getCanonicalUrl(buildClassUrl(cls.slug, medium));
  const { orgId, siteId, breadcrumbId, nodes } = buildBaseGraphNodes(
    breadcrumbs,
    canonicalUrl,
    publishedMediums,
  );
  const dateModified = normalizeSchemaDate(cls.updatedAt);
  const courseName = `NCERT ${cls.name} Complete Syllabus`;
  const courseDescription = stripMarkdown(cls.overview);
  const ogImageUrl = buildOgImageUrl({
    title: `NCERT ${cls.name} Books, Notes & Solutions`,
    badge: cls.name,
  });

  return {
    '@context': 'https://schema.org',
    '@graph': [
      ...nodes,
      {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: courseName,
        description: courseDescription,
        inLanguage: locale,
        ...(dateModified ? { dateModified } : {}),
        isPartOf: { '@id': siteId },
        publisher: { '@id': orgId },
        primaryImageOfPage: {
          '@type': 'ImageObject',
          url: ogImageUrl,
          width: 1200,
          height: 630,
        },
        mainEntity: { '@id': `${canonicalUrl}#course` },
        ...(breadcrumbId ? { breadcrumb: { '@id': breadcrumbId } } : {}),
      },
      {
        '@type': 'Course',
        '@id': `${canonicalUrl}#course`,
        url: canonicalUrl,
        name: courseName,
        description: courseDescription,
        inLanguage: locale,
        educationalLevel: cls.name,
        isAccessibleForFree: true,
        provider: { '@id': orgId },
        ...(dateModified ? { dateModified } : {}),
        offers: {
          '@type': 'Offer',
          category: 'Free',
          price: 0,
          priceCurrency: 'INR',
          availability: 'https://schema.org/InStock',
        },
        hasCourseInstance: {
          '@type': 'CourseInstance',
          courseMode: 'online',
          inLanguage: locale,
        },
        mainEntityOfPage: { '@id': `${canonicalUrl}#webpage` },
      },
      {
        '@type': 'ItemList',
        '@id': `${canonicalUrl}#books`,
        name: `${cls.name} NCERT Textbooks`,
        numberOfItems: cls.books.length,
        itemListElement: cls.books.map((book, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: stripMarkdown(book.title),
          url: getCanonicalUrl(buildBookUrl(cls.slug, book.slug, book.medium)),
        })),
      },
    ],
  };
}

export function buildBookJsonLd(
  medium: MediumId,
  locale: string,
  cls: ClassDTO,
  book: BookDTO,
  breadcrumbs: BreadcrumbItem[],
  publishedMediums: readonly MediumId[] = [medium],
) {
  const canonicalUrl = getCanonicalUrl(buildBookUrl(cls.slug, book.slug, book.medium));
  const { orgId, siteId, breadcrumbId, nodes } = buildBaseGraphNodes(
    breadcrumbs,
    canonicalUrl,
    publishedMediums,
  );
  const dateModified = normalizeSchemaDate(book.updatedAt);
  const courseName = `${stripMarkdown(book.title)} — ${cls.name}`;
  const courseDescription = stripMarkdown(book.description);
  const ogImageUrl = buildOgImageUrl({
    title: courseName,
    badge: `${cls.name} · ${book.subjectName}`,
  });

  return {
    '@context': 'https://schema.org',
    '@graph': [
      ...nodes,
      {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: courseName,
        description: courseDescription,
        inLanguage: locale,
        ...(dateModified ? { dateModified } : {}),
        isPartOf: { '@id': siteId },
        publisher: { '@id': orgId },
        primaryImageOfPage: {
          '@type': 'ImageObject',
          url: ogImageUrl,
          width: 1200,
          height: 630,
        },
        mainEntity: { '@id': `${canonicalUrl}#course` },
        ...(breadcrumbId ? { breadcrumb: { '@id': breadcrumbId } } : {}),
      },
      {
        '@type': 'Course',
        '@id': `${canonicalUrl}#course`,
        url: canonicalUrl,
        name: courseName,
        description: courseDescription,
        inLanguage: locale,
        educationalLevel: cls.name,
        isAccessibleForFree: true,
        provider: { '@id': orgId },
        ...(dateModified ? { dateModified } : {}),
        offers: {
          '@type': 'Offer',
          category: 'Free',
          price: 0,
          priceCurrency: 'INR',
          availability: 'https://schema.org/InStock',
        },
        hasCourseInstance: {
          '@type': 'CourseInstance',
          courseMode: 'online',
          inLanguage: locale,
        },
        mainEntityOfPage: { '@id': `${canonicalUrl}#webpage` },
      },
      {
        '@type': 'ItemList',
        '@id': `${canonicalUrl}#chapters`,
        name: `${stripMarkdown(book.title)} Chapters`,
        numberOfItems: book.chapters.length,
        itemListElement: book.chapters.map((ch, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: `Chapter ${ch.number}: ${stripMarkdown(ch.title)}`,
          url: getCanonicalUrl(
            buildChapterUrl(cls.slug, book.slug, ch.chapterSlug, 'overview', ch.medium),
          ),
        })),
      },
    ],
  };
}

export function buildModuleJsonLd(
  chapter: ChapterFullDTO,
  locale: string,
  moduleSlug: ModuleSlug,
  breadcrumbs: BreadcrumbItem[],
  publishedMediums: readonly MediumId[] = ['en'],
) {
  const canonicalUrl = getCanonicalUrl(
    buildChapterUrl(
      chapter.classSlug,
      chapter.subjectSlug,
      chapter.chapterSlug,
      moduleSlug,
      chapter.medium,
    ),
  );
  const { orgId, siteId, breadcrumbId, nodes } = buildBaseGraphNodes(
    breadcrumbs,
    canonicalUrl,
    publishedMediums,
  );
  const moduleLabel = formatModuleLabel(moduleSlug);
  const plainTitle = stripMarkdown(chapter.title);
  const rawModuleDescription =
    chapter.moduleSeo?.[moduleSlug]?.metaDescription ||
    (moduleSlug === 'overview' ? chapter.shortDescription : undefined);
  const plainDescription = sanitizeMetaDescription(
    rawModuleDescription,
    `${moduleLabel} for NCERT ${chapter.className} ${chapter.subjectName} (${chapter.bookTitle}) Chapter ${chapter.number}: ${plainTitle}.`,
    220,
  );
  const dateModified = normalizeSchemaDate(chapter.updatedAt);
  const lastReviewed = normalizeSchemaDate(chapter.reviewer.verifiedDate);
  const ogImageUrl = buildOgImageUrl({
    title: `${plainTitle} — ${moduleLabel}`,
    badge: `${chapter.className} ${chapter.subjectName} · ${moduleLabel}`,
  });

  const authorNode = chapter.reviewer.authorName
    ? {
        '@type': 'Person',
        name: stripMarkdown(chapter.reviewer.authorName),
        affiliation: { '@id': orgId },
      }
    : { '@id': orgId };

  const reviewedByNode = {
    '@type': 'Person',
    name: stripMarkdown(chapter.reviewer.name),
    jobTitle: stripMarkdown(chapter.reviewer.credentials),
    affiliation: {
      '@type': 'Organization',
      name: stripMarkdown(chapter.reviewer.institution),
    },
  };

  const teaches =
    chapter.conceptTags && chapter.conceptTags.length > 0
      ? chapter.conceptTags.slice(0, 8).map((tag) => stripMarkdown(tag)).filter(Boolean)
      : undefined;

  const webPageNode: Record<string, unknown> = {
    '@type': 'WebPage',
    '@id': `${canonicalUrl}#webpage`,
    url: canonicalUrl,
    name: `${plainTitle} — ${moduleLabel}`,
    description: plainDescription,
    inLanguage: locale,
    ...(dateModified ? { dateModified } : {}),
    ...(lastReviewed ? { lastReviewed } : {}),
    reviewedBy: reviewedByNode,
    isPartOf: { '@id': siteId },
    publisher: { '@id': orgId },
    primaryImageOfPage: {
      '@type': 'ImageObject',
      url: ogImageUrl,
      width: 1200,
      height: 630,
    },
    mainEntity: { '@id': `${canonicalUrl}#resource` },
    ...(breadcrumbId ? { breadcrumb: { '@id': breadcrumbId } } : {}),
  };

  const learningResourceNode: Record<string, unknown> = {
    '@type': 'LearningResource',
    '@id': `${canonicalUrl}#resource`,
    url: canonicalUrl,
    name: `${plainTitle} — ${moduleLabel}`,
    description: plainDescription,
    educationalLevel: chapter.className,
    learningResourceType: moduleSlug === 'quiz' ? 'MCQ Practice Assessment' : moduleLabel,
    audience: {
      '@type': 'EducationalAudience',
      educationalRole: 'student',
    },
    about: {
      '@type': 'Thing',
      name: `${chapter.className} ${chapter.subjectName}: ${plainTitle}`,
    },
    ...(teaches && teaches.length > 0 ? { teaches } : {}),
    ...(moduleSlug === 'quiz' && chapter.quizQuestions.length > 0
      ? {
          assesses: `NCERT ${chapter.className} ${chapter.subjectName} Chapter ${chapter.number} concepts (${chapter.quizQuestions.length} multiple-choice questions)`,
        }
      : {}),
    image: {
      '@type': 'ImageObject',
      url: ogImageUrl,
      width: 1200,
      height: 630,
    },
    inLanguage: locale,
    isAccessibleForFree: true,
    ...(dateModified ? { dateModified } : {}),
    author: authorNode,
    editor: reviewedByNode,
    publisher: { '@id': orgId },
    isPartOf: { '@id': siteId },
    mainEntityOfPage: { '@id': `${canonicalUrl}#webpage` },
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [...nodes, webPageNode, learningResourceNode],
  };
}

export function formatModuleLabel(moduleSlug: ModuleSlug): string {
  switch (moduleSlug) {
    case 'overview':
      return 'Chapter Overview';
    case 'notes':
      return 'Revision Notes';
    case 'solutions':
      return 'NCERT Solutions';
    case 'important-questions':
      return 'Important Questions';
    case 'quiz':
      return 'MCQ Quizzes';
  }
}
