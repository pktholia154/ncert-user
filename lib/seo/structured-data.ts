import type {
  BookDTO,
  ChapterFullDTO,
  ClassDTO,
  MediumId,
  ModuleSlug,
  QuizQuestion,
  TaxonomyDTO,
} from '@/lib/types/curriculum';

export const SITE_NAME = 'NCERT+ Studio';
export const DEFAULT_SITE_URL = 'https://ncert-plus.web.app';

export function getSiteBaseUrl(): string {
  const raw = process.env.APP_URL || process.env.NEXT_PUBLIC_SITE_URL || DEFAULT_SITE_URL;
  return raw.replace(/\/+$/, '');
}

export function getCanonicalUrl(pathname: string): string {
  const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const normalized = cleanPath === '/' ? '/en' : cleanPath.replace(/\/+$/, '');
  return `${getSiteBaseUrl()}${normalized}`;
}

export function getHreflangAlternates(pathWithoutMedium: string): Record<string, string> {
  const suffix = pathWithoutMedium
    ? pathWithoutMedium.startsWith('/')
      ? pathWithoutMedium
      : `/${pathWithoutMedium}`
    : '';
  const base = getSiteBaseUrl();
  return {
    en: `${base}/en${suffix}`,
    hi: `${base}/hi${suffix}`,
    'x-default': `${base}/en${suffix}`,
  };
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
      name: crumb.name,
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
        description: `Complete NCERT syllabus hub for ${taxonomy.classes.length} classes with ${taxonomy.stats.chapters} chapters and ${taxonomy.stats.quizzes} practice quizzes.`,
        numberOfItems: taxonomy.classes.length,
        itemListElement: taxonomy.classes.map((cls, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          url: getCanonicalUrl(`/${taxonomy.medium}/${cls.slug}`),
          name: cls.name,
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
        description: cls.overview,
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
          name: book.title,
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
        name: `${book.title} — ${cls.name}`,
        description: book.description,
        inLanguage: locale,
        educationalLevel: cls.name,
        provider: { '@id': orgId },
        dateModified: book.updatedAt,
      },
      {
        '@type': 'ItemList',
        '@id': `${canonicalUrl}#chapters`,
        name: `${book.title} Chapters`,
        numberOfItems: book.chapters.length,
        itemListElement: book.chapters.map((ch, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: `Chapter ${ch.number}: ${ch.title}`,
          url: getCanonicalUrl(`/${medium}/${cls.slug}/${book.slug}/${ch.chapterSlug}/overview`),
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
) {
  const canonicalUrl = getCanonicalUrl(
    `/${chapter.medium}/${chapter.classSlug}/${chapter.subjectSlug}/${chapter.chapterSlug}/${moduleSlug}`,
  );
  const { orgId, nodes } = buildBaseGraphNodes(breadcrumbs, canonicalUrl);

  const entityNode =
    moduleSlug === 'quiz'
      ? buildQuizNode(chapter, canonicalUrl, locale, chapter.quizQuestions)
      : {
          '@type': 'LearningResource',
          '@id': `${canonicalUrl}#resource`,
          name: `${chapter.title} — ${formatModuleLabel(moduleSlug)}`,
          description: chapter.shortDescription,
          educationalLevel: chapter.className,
          learningResourceType: formatModuleLabel(moduleSlug),
          inLanguage: locale,
          dateModified: chapter.updatedAt,
          author: {
            '@type': 'Person',
            name: chapter.reviewer.name,
            jobTitle: chapter.reviewer.credentials,
          },
          publisher: { '@id': orgId },
        };

  return {
    '@context': 'https://schema.org',
    '@graph': [...nodes, entityNode],
  };
}

function buildQuizNode(
  chapter: ChapterFullDTO,
  canonicalUrl: string,
  locale: string,
  questions: QuizQuestion[],
) {
  return {
    '@type': 'Quiz',
    '@id': `${canonicalUrl}#quiz`,
    name: `${chapter.title} MCQ Practice Quiz`,
    about: {
      '@type': 'Thing',
      name: `${chapter.className} ${chapter.subjectName}: ${chapter.title}`,
    },
    educationalLevel: chapter.className,
    inLanguage: locale,
    dateModified: chapter.updatedAt,
    hasPart: questions.slice(0, 6).map((q) => ({
      '@type': 'Question',
      eduQuestionType: 'Multiple choice',
      name: q.prompt,
      acceptedAnswer: {
        '@type': 'Answer',
        text: q.options[q.correctIndex] ?? '',
      },
    })),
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
