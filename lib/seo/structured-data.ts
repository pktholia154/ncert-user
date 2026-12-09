import type {
  BookDTO,
  ChapterFullDTO,
  ClassDTO,
  MediumId,
  ModuleSlug,
  TaxonomyDTO,
} from '@/lib/types/curriculum';

export const SITE_NAME = 'NCERT+ Studio';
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

export function getCanonicalUrl(pathname: string): string {
  const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const normalized = cleanPath === '/' ? '/en' : cleanPath.replace(/\/+$/, '');
  return `${getSiteBaseUrl()}${normalized}`;
}

export function getHreflangAlternates(
  pathWithoutMedium: string,
  availableMediums: readonly MediumId[] = ['en', 'hi'],
): Record<string, string> {
  const suffix = pathWithoutMedium
    ? pathWithoutMedium.startsWith('/')
      ? pathWithoutMedium
      : `/${pathWithoutMedium}`
    : '';
  const base = getSiteBaseUrl();
  const unique = Array.from(new Set(availableMediums));
  const alternates: Record<string, string> = {};

  if (unique.includes('en')) {
    alternates.en = `${base}/en${suffix}`;
  }
  if (unique.includes('hi')) {
    alternates.hi = `${base}/hi${suffix}`;
  }

  const defaultMedium: MediumId = unique.includes('en') ? 'en' : unique[0] ?? 'en';
  alternates['x-default'] = `${base}/${defaultMedium}${suffix}`;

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

/**
 * Repairs unclosed parentheses (e.g. `(Class 6` or `(Class`) and cleans
 * truncated CMS/Firestore titles so `<title>`, `og:title`, and `twitter:title`
 * are always balanced, readable, and complete.
 */
export function sanitizeMetaTitle(
  rawTitle: string | undefined,
  fallbackTitle: string,
  options?: { className?: string; maxLength?: number },
): string {
  const maxLength = options?.maxLength ?? 68;
  const className = options?.className ? stripMarkdown(options.className) : '';
  let text = stripMarkdown(rawTitle || '') || stripMarkdown(fallbackTitle);

  if (!text) return SITE_NAME;

  // Repair unclosed trailing parentheses like "(Class 6" or "(Class"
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

  // Balance any stray unmatched closing parenthesis or square bracket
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

  // Strip trailing dangling punctuation
  text = text.replace(/[\s\-–—:,;]+$/, '').trim();

  // If still excessively long, shorten cleanly at word/delimiter boundary without leaving unclosed parens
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

/**
 * Produces a complete, non-truncated meta description (<= 160 chars) ending
 * cleanly with terminal punctuation — never slicing mid-word or mid-clause.
 */
export function sanitizeMetaDescription(
  rawDescription: string | undefined,
  fallbackDescription: string,
  maxLength = 158,
): string {
  let text = stripMarkdown(rawDescription || '') || stripMarkdown(fallbackDescription);
  if (!text) return '';

  // Repair mid-sentence Firestore descriptions lacking terminal punctuation
  if (!/[.!?।]$/.test(text)) {
    // Drop dangling trailing clauses like ", and extended" or ", including"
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
      // If it ends as a comma-separated list without a final "and", complete it grammatically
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

  // Enforce maxLength at a clean sentence or word boundary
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
 * Escapes `<` as `\u003c` to prevent script-tag breakout in inline JSON-LD.
 */
export function serializeJsonLd(graph: Record<string, unknown>): string {
  return JSON.stringify(graph).replace(/</g, '\\u003c');
}

export interface BreadcrumbItem {
  name: string;
  href: string;
}

export function buildBaseGraphNodes(breadcrumbs: BreadcrumbItem[], canonicalUrl: string) {
  const baseUrl = getSiteBaseUrl();
  const orgId = `${baseUrl}/#organization`;
  const siteId = `${baseUrl}/#website`;

  const breadcrumbNode = {
    '@type': 'BreadcrumbList',
    '@id': `${canonicalUrl}#breadcrumb`,
    itemListElement: breadcrumbs.map((crumb, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: stripMarkdown(crumb.name),
      item: getCanonicalUrl(crumb.href),
    })),
  };

  return {
    orgId,
    siteId,
    nodes: [
      {
        '@type': 'Organization',
        '@id': orgId,
        name: SITE_NAME,
        url: baseUrl,
        logo: {
          '@type': 'ImageObject',
          url: `${baseUrl}/favicon.svg`,
        },
      },
      {
        '@type': 'WebSite',
        '@id': siteId,
        url: baseUrl,
        name: SITE_NAME,
        publisher: { '@id': orgId },
        inLanguage: ['en-IN', 'hi-IN'],
      },
      breadcrumbNode,
    ],
  };
}

export function buildHomeJsonLd(taxonomy: TaxonomyDTO, breadcrumbs: BreadcrumbItem[]) {
  const canonicalUrl = getCanonicalUrl(`/${taxonomy.medium}`);
  const { orgId, nodes } = buildBaseGraphNodes(breadcrumbs, canonicalUrl);

  return {
    '@context': 'https://schema.org',
    '@graph': [
      ...nodes,
      {
        '@type': 'ItemList',
        '@id': `${canonicalUrl}#classes`,
        name: `NCERT Classes (${taxonomy.label})`,
        description: `Complete NCERT syllabus hub for ${taxonomy.classes.length} ${taxonomy.classes.length === 1 ? 'class' : 'classes'} with ${taxonomy.stats.chapters} ${taxonomy.stats.chapters === 1 ? 'chapter' : 'chapters'} and ${taxonomy.stats.quizzes} practice questions.`,
        numberOfItems: taxonomy.classes.length,
        itemListElement: taxonomy.classes.map((cls, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          url: getCanonicalUrl(`/${taxonomy.medium}/${cls.slug}`),
          name: stripMarkdown(cls.name),
        })),
      },
      {
        '@type': 'WebPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: `${SITE_NAME} — ${taxonomy.label} Curriculum Hub`,
        inLanguage: taxonomy.locale,
        dateModified: taxonomy.updatedAt,
        publisher: { '@id': orgId },
        breadcrumb: { '@id': `${canonicalUrl}#breadcrumb` },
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
  }>,
  breadcrumbs: BreadcrumbItem[],
) {
  const canonicalUrl = getCanonicalUrl(`/${taxonomy.medium}/explore`);
  const { orgId, nodes } = buildBaseGraphNodes(breadcrumbs, canonicalUrl);

  return {
    '@context': 'https://schema.org',
    '@graph': [
      ...nodes,
      {
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#collection`,
        url: canonicalUrl,
        name: `Explore All NCERT Chapters (${taxonomy.label})`,
        description: `Complete searchable index of ${chapters.length} published NCERT chapters across ${taxonomy.stats.classes} classes.`,
        inLanguage: taxonomy.locale,
        dateModified: taxonomy.updatedAt,
        publisher: { '@id': orgId },
        breadcrumb: { '@id': `${canonicalUrl}#breadcrumb` },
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
            `/${taxonomy.medium}/${ch.classSlug}/${ch.subjectSlug}/${ch.chapterSlug}/overview`,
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
) {
  const canonicalUrl = getCanonicalUrl(`/${medium}/${cls.slug}`);
  const { orgId, nodes } = buildBaseGraphNodes(breadcrumbs, canonicalUrl);

  return {
    '@context': 'https://schema.org',
    '@graph': [
      ...nodes,
      {
        '@type': 'Course',
        '@id': `${canonicalUrl}#course`,
        name: `NCERT ${cls.name} Complete Syllabus`,
        description: stripMarkdown(cls.overview),
        inLanguage: locale,
        educationalLevel: cls.name,
        provider: { '@id': orgId },
        dateModified: cls.updatedAt,
        numberOfCredits: cls.bookCount,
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
          url: getCanonicalUrl(`/${medium}/${cls.slug}/${book.slug}`),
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
) {
  const canonicalUrl = getCanonicalUrl(`/${medium}/${cls.slug}/${book.slug}`);
  const { orgId, nodes } = buildBaseGraphNodes(breadcrumbs, canonicalUrl);

  return {
    '@context': 'https://schema.org',
    '@graph': [
      ...nodes,
      {
        '@type': 'Course',
        '@id': `${canonicalUrl}#course`,
        name: `${stripMarkdown(book.title)} — ${cls.name}`,
        description: stripMarkdown(book.description),
        inLanguage: locale,
        educationalLevel: cls.name,
        provider: { '@id': orgId },
        dateModified: book.updatedAt,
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
          url: getCanonicalUrl(`/${medium}/${cls.slug}/${book.slug}/${ch.chapterSlug}/overview`),
        })),
      },
    ],
  };
}

/**
 * Emits GSC-compliant `LearningResource` JSON-LD with E-E-A-T `author` and `reviewedBy`
 * across all chapter modules (including `quiz`, replacing Google's Jan 2026 deprecated
 * Practice Problems / `Quiz` rich-result schema).
 */
export function buildModuleJsonLd(
  chapter: ChapterFullDTO,
  locale: string,
  moduleSlug: ModuleSlug,
  breadcrumbs: BreadcrumbItem[],
) {
  const canonicalUrl = getCanonicalUrl(
    `/${chapter.medium}/${chapter.classSlug}/${chapter.subjectSlug}/${chapter.chapterSlug}/${moduleSlug}`,
  );
  const { orgId, siteId, nodes } = buildBaseGraphNodes(breadcrumbs, canonicalUrl);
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

  const learningResourceNode: Record<string, unknown> = {
    '@type': 'LearningResource',
    '@id': `${canonicalUrl}#resource`,
    url: canonicalUrl,
    name: `${plainTitle} — ${moduleLabel}`,
    description: plainDescription,
    educationalLevel: chapter.className,
    learningResourceType: moduleSlug === 'quiz' ? 'MCQ Practice Assessment' : moduleLabel,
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
    inLanguage: locale,
    isAccessibleForFree: true,
    dateModified: chapter.updatedAt,
    author: authorNode,
    reviewedBy: reviewedByNode,
    publisher: { '@id': orgId },
    isPartOf: { '@id': siteId },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': canonicalUrl,
    },
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [...nodes, learningResourceNode],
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
