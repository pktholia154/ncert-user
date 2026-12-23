import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_URL,
  getCanonicalUrl,
  getHreflangAlternates,
  buildHreflangAlternatesFromMap,
  buildOgImageUrl,
  formatOgLocale,
  normalizeSchemaDate,
  stripMarkdown,
  sanitizeMetaTitle,
  sanitizeMetaDescription,
  serializeJsonLd,
  buildHomeJsonLd,
  buildClassJsonLd,
  buildBookJsonLd,
  buildModuleJsonLd,
  SITE_NAME,
  SITE_LOGO_PATH,
} from './structured-data';
import {
  buildIndexNowPayload,
  isIndexNowEligiblePath,
  maskIndexNowKey,
  parseRetryAfterMs,
} from './indexnow';
import {
  INDEXNOW_POLICY_BOUNDS,
  applySubmissionOutcome,
  computeBackoffMs,
  countSubmittedLast24h,
  hashIndexNowUrl,
  sanitizePolicyConfig,
  selectSmartBatch,
  type IndexNowCandidate,
  type IndexNowRuntimeState,
} from './indexnow-scheduler';
import {
  matchesLang,
  normalizePreferredLang,
  buildHomeUrl,
  buildClassUrl,
  buildBookUrl,
  buildChapterUrl,
  deriveConceptKey,
  resolveLanguageSwitchTarget,
  inferFromSubject,
  resolveContentHtmlLang,
  getContentLocaleMeta,
  type SwitcherCatalogView,
} from '../i18n/languages';
import {
  buildSearchIndex,
  searchCurriculum,
  resolveRouteRegistryEntry,
  computeQuizScore,
  decodeFirestoreDoc,
  unwrapFsNestedHeaders,
  unwrapFsNestedRows,
  normalizeFirestoreBlocks,
  normalizeModuleSlug,
  type SitemapTaxonomyBundle,
} from '../data/firestore-reader';
import {
  buildSitemapShards,
  renderSitemapIndexXml,
  renderSitemapUrlsetXml,
  resetLastKnownGoodSitemapBundle,
  resolveSitemapBundleWithFallback,
  SITEMAP_SHARD_LIMIT,
  SITEMAP_XML_RESPONSE_HEADERS,
} from './sitemap';
import robots from '../../app/robots';
import type { ChapterFullDTO, ClassDTO, TaxonomyDTO } from '../types/curriculum';

const SAMPLE_LIVE_TAXONOMY: TaxonomyDTO = {
  medium: 'en',
  label: 'English Medium',
  nativeLabel: 'English',
  locale: 'en-IN',
  source: 'firestore-default',
  updatedAt: '2026-12-02T12:39:44.267Z',
  stats: { classes: 1, books: 1, chapters: 1, quizzes: 42 },
  classes: [
    {
      id: 'en_class-6',
      slug: 'class-6',
      gradeNumber: 6,
      name: 'Class 6',
      tagline: 'CBSE & NCERT Class 6 Curriculum',
      overview: 'Structured NCERT Class 6 study library.',
      bookCount: 1,
      chapterCount: 1,
      quizCount: 42,
      emblem: { code: '06', palette: 'teal', motif: 'flask' },
      subjects: ['Science'],
      updatedAt: '2026-12-02T12:39:44.267Z',
      books: [
        {
          id: 'en_class-6_curiosity',
          slug: 'science',
          bookCode: 'curiosity',
          title: 'Curiosity — Science',
          subjectName: 'Science',
          subjectCategory: 'Science',
          medium: 'en',
          ncertCode: 'NCERT · CURIOSITY',
          description: 'Official NCERT Class 6 Science Curiosity syllabus.',
          chapterCount: 1,
          quizCount: 42,
          emblem: { code: 'S6', palette: 'emerald', motif: 'flask' },
          updatedAt: '2026-12-02T12:39:44.267Z',
          chapters: [
            {
              id: 'ch_en_class_6_science_curiosity_3',
              chapterKey: 'ch_en_class_6_science_curiosity_3',
              conceptKey: 'cbse_class-6_science_curiosity_ch3',
              number: 3,
              chapterSlug: 'chapter-3-mindful-eating-a-path-to-a-healthy-body',
              title: 'Mindful Eating: A Path to a Healthy Body',
              shortDescription: 'Essential nutrients, deficiency diseases, millets, and food miles.',
              estimatedMinutes: 18,
              quizCount: 42,
              availableTiers: ['foundation', 'board', 'competitive'],
              medium: 'en',
              classSlug: 'class-6',
              className: 'Class 6',
              subjectSlug: 'science',
              subjectName: 'Science',
              bookTitle: 'Curiosity',
              updatedAt: '2026-12-02T12:39:44.267Z',
            },
          ],
        },
      ],
    },
  ],
};

const SAMPLE_HI_TAXONOMY: TaxonomyDTO = {
  medium: 'hi',
  label: 'Hindi Medium',
  nativeLabel: 'हिन्दी',
  locale: 'hi-IN',
  source: 'firestore-default',
  updatedAt: '2026-12-04T09:00:00.000Z',
  stats: { classes: 1, books: 1, chapters: 1, quizzes: 30 },
  classes: [
    {
      id: 'hi_class-6',
      slug: 'class-6',
      gradeNumber: 6,
      name: 'Class 6',
      tagline: 'CBSE & NCERT Class 6 Hindi Medium',
      overview: 'NCERT Class 6 Hindi Medium curriculum.',
      bookCount: 1,
      chapterCount: 1,
      quizCount: 30,
      emblem: { code: '06', palette: 'teal', motif: 'flask' },
      subjects: ['Vigyan'],
      updatedAt: '2026-12-04T09:00:00.000Z',
      books: [
        {
          id: 'hi_class-6_curiosity',
          slug: 'vigyan',
          bookCode: 'curiosity',
          title: 'Jigyasa — Vigyan',
          subjectName: 'Vigyan',
          subjectCategory: 'Science',
          medium: 'hi',
          ncertCode: 'NCERT · JIGYASA',
          description: 'Official NCERT Class 6 Vigyan syllabus.',
          chapterCount: 1,
          quizCount: 30,
          emblem: { code: 'V6', palette: 'emerald', motif: 'flask' },
          updatedAt: '2026-12-04T09:00:00.000Z',
          chapters: [
            {
              id: 'ch_hi_class_6_vigyan_curiosity_3',
              chapterKey: 'ch_hi_class_6_vigyan_curiosity_3',
              conceptKey: 'cbse_class-6_science_curiosity_ch3',
              number: 3,
              chapterSlug: 'adhyay-3-uchit-aahar-swasth-sharir-ka-aadhar',
              title: 'उचित आहार: स्वस्थ शरीर का आधार',
              shortDescription: 'पोषक तत्व, संतुलित आहार और मोटे अनाज।',
              estimatedMinutes: 18,
              quizCount: 30,
              availableTiers: ['foundation', 'board', 'competitive'],
              medium: 'hi',
              classSlug: 'class-6',
              className: 'Class 6',
              subjectSlug: 'vigyan',
              subjectName: 'Vigyan',
              bookTitle: 'Jigyasa',
              updatedAt: '2026-12-04T09:00:00.000Z',
            },
          ],
        },
      ],
    },
  ],
};

const SAMPLE_NIL_CLASS: ClassDTO = {
  id: 'nil_class-6',
  slug: 'class-6',
  gradeNumber: 6,
  name: 'Class 6',
  tagline: 'Language Subjects',
  overview: 'NCERT Class 6 language textbooks.',
  bookCount: 1,
  chapterCount: 1,
  quizCount: 15,
  emblem: { code: '06', palette: 'indigo', motif: 'book' },
  subjects: ['Hindi'],
  updatedAt: '2026-12-03T10:00:00.000Z',
  books: [
    {
      id: 'nil_class-6_malhar',
      slug: 'hindi-malhar',
      bookCode: 'malhar',
      title: 'Malhar — Hindi',
      subjectName: 'Hindi',
      subjectCategory: 'Languages',
      medium: 'nil',
      ncertCode: 'NCERT · MALHAR',
      description: 'Official NCERT Class 6 Hindi Malhar textbook.',
      chapterCount: 1,
      quizCount: 15,
      emblem: { code: 'HI', palette: 'amber', motif: 'book' },
      updatedAt: '2026-12-03T10:00:00.000Z',
      chapters: [
        {
          id: 'ch_nil_class_6_hindi_malhar_1',
          chapterKey: 'ch_nil_class_6_hindi_malhar_1',
          conceptKey: 'cbse_class-6_hindi-malhar_malhar_ch1',
          number: 1,
          chapterSlug: 'chapter-1-matrubhumi',
          title: 'मातृभूमि',
          shortDescription: 'कविता का सारांश और अभ्यास प्रश्न।',
          estimatedMinutes: 12,
          quizCount: 15,
          availableTiers: ['foundation', 'board'],
          medium: 'nil',
          classSlug: 'class-6',
          className: 'Class 6',
          subjectSlug: 'hindi-malhar',
          subjectName: 'Hindi',
          bookTitle: 'Malhar',
          updatedAt: '2026-12-03T10:00:00.000Z',
        },
      ],
    },
  ],
};

test('matchesLang and permanent URL builders enforce en-at-root and single canonical nil URLs', () => {
  assert.equal(matchesLang('en', 'en'), true);
  assert.equal(matchesLang('nil', 'en'), true);
  assert.equal(matchesLang('hi', 'en'), false);
  assert.equal(matchesLang('hi', 'hi'), true);
  assert.equal(matchesLang('nil', 'hi'), true);
  assert.equal(matchesLang('ta', 'hi'), false);
  assert.equal(matchesLang('nil', 'ta'), true);

  assert.equal(normalizePreferredLang('nil'), 'en');
  assert.equal(normalizePreferredLang('ta'), 'ta');
  assert.equal(normalizePreferredLang('unknown'), 'en');

  assert.equal(buildHomeUrl('en'), '/');
  assert.equal(buildHomeUrl('hi'), '/hi');
  assert.equal(buildClassUrl('class-10', 'en'), '/class-10');
  assert.equal(buildClassUrl('class-10', 'hi'), '/hi/class-10');
  assert.equal(buildBookUrl('class-10', 'science', 'en'), '/class-10/science');
  assert.equal(buildBookUrl('class-10', 'science', 'hi'), '/hi/class-10/science');
  assert.equal(buildBookUrl('class-10', 'hindi-kshitij', 'nil'), '/class-10/hindi-kshitij');
  assert.equal(
    buildChapterUrl('class-10', 'hindi-kshitij', 'ch-1', 'notes', 'nil'),
    '/class-10/hindi-kshitij/ch-1/notes',
  );
  assert.equal(
    buildChapterUrl('class-10', 'science', 'ch-1', 'notes', 'hi'),
    '/hi/class-10/science/ch-1/notes',
  );
  assert.equal(
    deriveConceptKey('class-10', 'math', 'math', 11),
    'cbse_class-10_math_math_ch11',
  );
});

test('resolveLanguageSwitchTarget handles hubs, nil stay-on-page, conceptKey sibling match, and fallback', () => {
  const catalog: SwitcherCatalogView = {
    availableMediums: ['en', 'hi', 'ta'],
    classesByMedium: {
      en: ['class-6', 'class-10'],
      hi: ['class-6', 'class-10'],
      ta: ['class-6'],
    },
    items: [
      {
        conceptKey: 'cbse_class-6_science_curiosity_ch3',
        medium: 'en',
        classSlug: 'class-6',
        subjectSlug: 'science',
        chapterSlug: 'chapter-3-mindful-eating',
        url: '/class-6/science/chapter-3-mindful-eating/overview',
      },
      {
        conceptKey: 'cbse_class-6_science_curiosity_ch3',
        medium: 'hi',
        classSlug: 'class-6',
        subjectSlug: 'vigyan',
        chapterSlug: 'adhyay-3-uchit-aahar',
        url: '/hi/class-6/vigyan/adhyay-3-uchit-aahar/overview',
      },
    ],
  };

  // 1. Hub switching
  assert.deepEqual(resolveLanguageSwitchTarget('hi', { kind: 'home', routeMedium: 'en' }, catalog), {
    navigateTo: '/hi',
    stayOnPage: false,
  });
  assert.deepEqual(
    resolveLanguageSwitchTarget('hi', { kind: 'class', routeMedium: 'en', classSlug: 'class-10' }, catalog),
    { navigateTo: '/hi/class-10', stayOnPage: false },
  );
  assert.deepEqual(
    resolveLanguageSwitchTarget('ta', { kind: 'class', routeMedium: 'en', classSlug: 'class-10' }, catalog),
    { navigateTo: '/ta', stayOnPage: false },
  );

  // 2. Language subject ('nil') chapter stays on page
  assert.deepEqual(
    resolveLanguageSwitchTarget(
      'hi',
      {
        kind: 'chapter',
        routeMedium: 'en',
        contentMedium: 'nil',
        classSlug: 'class-6',
        subjectSlug: 'hindi-malhar',
        chapterSlug: 'chapter-1-matrubhumi',
        moduleSlug: 'notes',
      },
      catalog,
    ),
    { navigateTo: null, stayOnPage: true },
  );

  // 3. Non-'nil' chapter resolves sibling by conceptKey across localized slugs and preserves moduleSlug
  assert.deepEqual(
    resolveLanguageSwitchTarget(
      'hi',
      {
        kind: 'chapter',
        routeMedium: 'en',
        contentMedium: 'en',
        classSlug: 'class-6',
        subjectSlug: 'science',
        chapterSlug: 'chapter-3-mindful-eating',
        moduleSlug: 'solutions',
        conceptKey: 'cbse_class-6_science_curiosity_ch3',
      },
      catalog,
    ),
    {
      navigateTo: '/hi/class-6/vigyan/adhyay-3-uchit-aahar/solutions',
      stayOnPage: false,
    },
  );

  // 4. Non-'nil' chapter without matching conceptKey falls back to /{nextLang}/{classSlug}
  assert.deepEqual(
    resolveLanguageSwitchTarget(
      'ta',
      {
        kind: 'chapter',
        routeMedium: 'en',
        contentMedium: 'en',
        classSlug: 'class-6',
        subjectSlug: 'science',
        chapterSlug: 'chapter-3-mindful-eating',
        moduleSlug: 'notes',
        conceptKey: 'cbse_class-6_science_curiosity_ch3',
      },
      catalog,
    ),
    { navigateTo: '/ta/class-6', stayOnPage: false },
  );
});

test('getCanonicalUrl normalizes root to / (no /en prefix), strips trailing slashes, and locks canonical host', () => {
  assert.equal(DEFAULT_SITE_URL, 'https://ncert-ed.com');
  assert.equal(getCanonicalUrl('/'), 'https://ncert-ed.com/');
  assert.equal(getCanonicalUrl('/class-6/'), 'https://ncert-ed.com/class-6');
  assert.equal(getCanonicalUrl('hi/class-6/science'), 'https://ncert-ed.com/hi/class-6/science');
});

test('getHreflangAlternates and buildHreflangAlternatesFromMap emit clean root/regional reciprocal locales', () => {
  const both = getHreflangAlternates('/class-6/science', ['en', 'hi']);
  assert.equal(both.en, 'https://ncert-ed.com/class-6/science');
  assert.equal(both.hi, 'https://ncert-ed.com/hi/class-6/science');
  assert.equal(both['x-default'], both.en);

  const enOnly = getHreflangAlternates('/class-6/science', ['en']);
  assert.equal(enOnly.en, 'https://ncert-ed.com/class-6/science');
  assert.equal(enOnly.hi, undefined);
  assert.equal(enOnly['x-default'], enOnly.en);

  const localized = buildHreflangAlternatesFromMap({
    en: '/class-6/science/chapter-3/overview',
    hi: '/hi/class-6/vigyan/adhyay-3/overview',
  });
  assert.equal(localized.en, 'https://ncert-ed.com/class-6/science/chapter-3/overview');
  assert.equal(localized.hi, 'https://ncert-ed.com/hi/class-6/vigyan/adhyay-3/overview');
  assert.equal(localized['x-default'], localized.en);
  assert.deepEqual(buildHreflangAlternatesFromMap({}), {});
});

test('sanitizeMetaTitle repairs unclosed parentheses and strips Markdown', () => {
  const fixedQuiz = sanitizeMetaTitle(
    'Mindful Eating: A Path to a Healthy Body MCQ Quiz (Class 6',
    'Mindful Eating — MCQ Quizzes',
    { className: 'Class 6' },
  );
  assert.equal(fixedQuiz.includes('(Class 6)'), true);
  assert.equal((fixedQuiz.match(/\(/g) || []).length, (fixedQuiz.match(/\)/g) || []).length);

  const fixedSolutions = sanitizeMetaTitle(
    'NCERT Solutions: Mindful Eating: A Path to a Healthy Body (Class',
    'Mindful Eating — NCERT Solutions',
    { className: 'Class 6' },
  );
  assert.equal(fixedSolutions.includes('(Class 6)'), true);
  assert.equal(
    (fixedSolutions.match(/\(/g) || []).length,
    (fixedSolutions.match(/\)/g) || []).length,
  );
});

test('sanitizeMetaDescription repairs truncated CMS descriptions cleanly', () => {
  const solDesc = sanitizeMetaDescription(
    'Complete solutions for all in text activity questions across the chapter, all thirteen Let Us Enhance Our Learning back exercise questions, and extended',
    'Fallback description.',
  );
  assert.ok(solDesc.length <= 160);
  assert.equal(solDesc.endsWith('.'), true);
  assert.equal(solDesc.includes('and extended'), false);

  const quizDesc = sanitizeMetaDescription(
    'Test your understanding of regional Indian diets, major food nutrients, vitamin and mineral deficiencies, starch, fat, and protein tests, nutri-cereals',
    'Fallback description.',
  );
  assert.ok(quizDesc.length <= 160);
  assert.equal(quizDesc.endsWith('.'), true);
});

test('stripMarkdown and buildOgImageUrl sanitize markup and stay outside /api/', () => {
  assert.equal(
    stripMarkdown("What is *'annena jātāni jīvanti'* in **Upanishads**?"),
    "What is 'annena jātāni jīvanti' in Upanishads?",
  );
  const og = buildOgImageUrl({ title: 'Mindful Eating (Class 6)', badge: 'Class 6 Science' });
  assert.equal(og.includes('/api/'), false);
  assert.equal(og.includes('/og?'), true);
});

test('serializeJsonLd escapes script breakout `<` characters', () => {
  const safe = serializeJsonLd({ name: '</script><script>alert(1)</script>' });
  assert.equal(safe.includes('<'), false);
  assert.equal(safe.includes('\\u003c'), true);
});

test('buildHomeJsonLd, buildClassJsonLd, buildBookJsonLd, and buildModuleJsonLd emit GSC-compliant Schema.org @graph', () => {
  const homeGraph = buildHomeJsonLd(SAMPLE_LIVE_TAXONOMY, [{ name: 'Home', href: '/' }]);
  assert.equal(homeGraph['@context'], 'https://schema.org');
  assert.ok(Array.isArray(homeGraph['@graph']));
  // Single-item breadcrumb must be omitted on Home (GSC invalid 1-item breadcrumb guard)
  assert.equal(homeGraph['@graph'].some((n) => n['@type'] === 'BreadcrumbList'), false);
  assert.ok(homeGraph['@graph'].some((n) => n['@type'] === 'WebPage'));
  assert.ok(homeGraph['@graph'].some((n) => n['@type'] === 'ItemList'));

  const org = homeGraph['@graph'].find((n) => n['@type'] === 'Organization') as Record<string, unknown>;
  assert.ok(org);
  assert.equal(org.name, SITE_NAME);
  assert.equal(org.name, 'NCERT/CBSE');
  assert.equal(org.alternateName, 'NCERT-ED');
  const logo = org.logo as Record<string, unknown>;
  assert.equal(logo.url, `https://ncert-ed.com${SITE_LOGO_PATH}`);
  assert.equal(logo.width, 512);
  assert.equal(logo.height, 512);

  // Class & Book hubs emit CollectionPage + GSC-compliant Course (offers + hasCourseInstance, no numberOfCredits)
  const sampleClass = SAMPLE_LIVE_TAXONOMY.classes[0];
  const sampleBook = sampleClass.books[0];
  const classGraph = buildClassJsonLd('en', 'en-IN', sampleClass, [
    { name: 'Home', href: '/' },
    { name: 'Class 6', href: '/class-6' },
  ]);
  assert.ok(classGraph['@graph'].some((n) => n['@type'] === 'CollectionPage'));
  assert.ok(classGraph['@graph'].some((n) => n['@type'] === 'BreadcrumbList'));
  const classCourse = classGraph['@graph'].find((n) => n['@type'] === 'Course') as Record<string, unknown>;
  assert.ok(classCourse);
  assert.equal(classCourse.isAccessibleForFree, true);
  assert.equal('numberOfCredits' in classCourse, false);
  assert.equal((classCourse.offers as Record<string, unknown>)?.price, 0);
  assert.equal((classCourse.offers as Record<string, unknown>)?.priceCurrency, 'INR');
  assert.equal((classCourse.hasCourseInstance as Record<string, unknown>)?.courseMode, 'online');

  const bookGraph = buildBookJsonLd('en', 'en-IN', sampleClass, sampleBook, [
    { name: 'Home', href: '/' },
    { name: 'Class 6', href: '/class-6' },
    { name: sampleBook.title, href: '/class-6/science' },
  ]);
  assert.ok(bookGraph['@graph'].some((n) => n['@type'] === 'CollectionPage'));
  const bookCourse = bookGraph['@graph'].find((n) => n['@type'] === 'Course') as Record<string, unknown>;
  assert.ok(bookCourse);
  assert.equal(bookCourse.isAccessibleForFree, true);
  assert.equal((bookCourse.offers as Record<string, unknown>)?.category, 'Free');
  assert.equal((bookCourse.hasCourseInstance as Record<string, unknown>)?.courseMode, 'online');

  const chSummary = sampleBook.chapters[0];
  const fullChapter: ChapterFullDTO = {
    ...chSummary,
    reviewer: {
      name: 'Manu Bala',
      authorName: 'Pardeep Tholia',
      credentials: 'CBSE Curriculum Reviewer',
      institution: 'NCERT/CBSE Editorial Panel',
      verifiedDate: '2026-12-02T12:39:44.267Z',
      reviewNote: 'Verified against official NCERT Curiosity textbook.',
    },
    modules: { overview: [], notes: [], solutions: [], 'important-questions': [] },
    quizSets: [],
    quizQuestions: [
      {
        id: 'q1',
        tier: 'foundation',
        prompt: "What does *'annena jatani jivanti'* mean?",
        options: ['A', 'Food gives life', 'C', 'D'],
        correctIndex: 1,
        explanation: 'Food gives life to living beings.',
        conceptTag: 'Recall',
      },
    ],
  };

  const quizGraph = buildModuleJsonLd(fullChapter, 'en-IN', 'quiz', [
    { name: 'Home', href: '/' },
    { name: 'Class 6', href: '/class-6' },
  ]);
  assert.equal(quizGraph['@graph'].some((n) => n['@type'] === 'Quiz'), false);
  const webPage = quizGraph['@graph'].find((n) => n['@type'] === 'WebPage') as Record<string, unknown>;
  assert.ok(webPage);
  assert.equal((webPage.reviewedBy as Record<string, unknown>)?.name, 'Manu Bala');
  assert.equal(webPage.lastReviewed, '2026-12-02T12:39:44.267Z');

  const resource = quizGraph['@graph'].find((n) => n['@type'] === 'LearningResource') as Record<
    string,
    unknown
  >;
  assert.ok(resource);
  assert.equal((resource.author as Record<string, unknown>)?.name, 'Pardeep Tholia');
  assert.equal((resource.editor as Record<string, unknown>)?.name, 'Manu Bala');
  assert.equal('reviewedBy' in resource, false);
  assert.equal((resource.audience as Record<string, unknown>)?.educationalRole, 'student');
  assert.equal(resource.isAccessibleForFree, true);
});

test('formatOgLocale and normalizeSchemaDate enforce OG & ISO-8601 standards', () => {
  assert.equal(formatOgLocale('en-IN'), 'en_IN');
  assert.equal(formatOgLocale('hi-IN'), 'hi_IN');
  assert.equal(normalizeSchemaDate('2026-12-02T12:39:44.267Z'), '2026-12-02T12:39:44.267Z');
  assert.equal(normalizeSchemaDate('2026-12-02'), '2026-12-02T00:00:00.000Z');
  assert.equal(normalizeSchemaDate('not-a-date'), undefined);
});

test('searchCurriculum ranks real chapter matches accurately', () => {
  const index = buildSearchIndex(SAMPLE_LIVE_TAXONOMY);
  const hits = searchCurriculum(index, 'Mindful Eating');
  assert.ok(hits.length > 0);
  assert.equal(hits[0].chapterSlug, 'chapter-3-mindful-eating-a-path-to-a-healthy-body');
  assert.equal(hits[0].classSlug, 'class-6');
});

test('resolveRouteRegistryEntry uses explicit live registry with zero hardcoded demo defaults', () => {
  assert.equal(resolveRouteRegistryEntry('/class-6/science/'), null);
  assert.equal(resolveRouteRegistryEntry('/archived-2019-syllabus'), null);

  const liveRegistry = [
    { fromPath: '/en/class-6/science', toPath: '/class-6/science', statusCode: 301 as const },
    { fromPath: '/removed-chapter', statusCode: 410 as const },
  ];

  const r301 = resolveRouteRegistryEntry('/en/class-6/science/', liveRegistry);
  assert.equal(r301?.statusCode, 301);
  assert.equal(r301?.toPath, '/class-6/science');

  const r410 = resolveRouteRegistryEntry('/removed-chapter', liveRegistry);
  assert.equal(r410?.statusCode, 410);

  assert.equal(resolveRouteRegistryEntry('/class-6/science', liveRegistry), null);
});

test('normalizeModuleSlug maps DB module aliases cleanly', () => {
  assert.equal(normalizeModuleSlug('revision-notes'), 'notes');
  assert.equal(normalizeModuleSlug('ncert-solutions'), 'solutions');
  assert.equal(normalizeModuleSlug('important-questions'), 'important-questions');
  assert.equal(normalizeModuleSlug('mcq-quiz'), 'quiz');
  assert.equal(normalizeModuleSlug('overview'), 'overview');
  assert.equal(normalizeModuleSlug('unknown-tab'), null);
});

test('unwrapFsNestedHeaders, unwrapFsNestedRows, and normalizeFirestoreBlocks decode real (default) schema', () => {
  const headers = unwrapFsNestedHeaders([{ __fsNestedArray: true, items: ['Sub-topics', 'Key Concepts'] }]);
  assert.deepEqual(headers, ['Sub-topics', 'Key Concepts']);

  const rows = unwrapFsNestedRows([
    { __fsNestedArray: true, items: ['3.1 What Do We Eat?', 'Food choices'] },
  ]);
  assert.deepEqual(rows, [['3.1 What Do We Eat?', 'Food choices']]);

  const blocks = normalizeFirestoreBlocks(
    [
      { type: 'heading', level: 2, text: 'Overview', anchorId: 'ov-1' },
      { type: 'para', text: 'Grounded in **Indian** wisdom.' },
      { type: 'callout', variant: 'exam_trap', title: 'Trap', text: 'Watch starch vs sugar.' },
      {
        type: 'table',
        title: 'Nutrients',
        headers: [{ __fsNestedArray: true, items: ['Nutrient', 'Role'] }],
        rows: [{ __fsNestedArray: true, items: ['Protein', 'Body building'] }],
      },
    ],
    'test',
  );
  assert.equal(blocks.length, 4);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[2].type, 'callout');
  assert.equal(blocks[3].type, 'comparisonTable');
});

test('computeQuizScore computes accurate totals and percentages', () => {
  const qs = [
    { id: 'q1', tier: 'foundation' as const, prompt: 'Q1', options: ['A', 'B'], correctIndex: 0, explanation: 'E1', conceptTag: 'T1' },
    { id: 'q2', tier: 'board' as const, prompt: 'Q2', options: ['A', 'B'], correctIndex: 1, explanation: 'E2', conceptTag: 'T2' },
    { id: 'q3', tier: 'competitive' as const, prompt: 'Q3', options: ['A', 'B'], correctIndex: 1, explanation: 'E3', conceptTag: 'T3' },
  ];
  const result = computeQuizScore(qs, { q1: 0, q2: 1, q3: 0 });
  assert.equal(result.score, 2);
  assert.equal(result.total, 3);
  assert.equal(result.accuracyPercent, 67);
  assert.equal(result.answeredCount, 3);
});

test('decodeFirestoreDoc decodes nested Firestore REST documents accurately', () => {
  const decoded = decodeFirestoreDoc({
    name: 'projects/ncert-plus/databases/(default)/documents/taxonomy/en_class-6_science',
    fields: {
      medium: { stringValue: 'en' },
      chapterNumber: { integerValue: '3' },
      active: { booleanValue: true },
      tags: { arrayValue: { values: [{ stringValue: 'cbse' }, { stringValue: 'ncert' }] } },
    },
  });
  assert.equal(decoded.id, 'en_class-6_science');
  assert.equal(decoded.medium, 'en');
  assert.equal(decoded.chapterNumber, 3);
  assert.equal(decoded.active, true);
  assert.deepEqual(decoded.tags, ['cbse', 'ncert']);
});

test('buildSitemapShards emits permanent multi-medium + nil shards with conceptKey hreflang and zero duplicate locs', () => {
  const taxonomyBundle: SitemapTaxonomyBundle = {
    publishedMediums: ['en', 'hi'],
    byMedium: new Map([
      ['en', SAMPLE_LIVE_TAXONOMY],
      ['hi', SAMPLE_HI_TAXONOMY],
    ]),
    nilClasses: [SAMPLE_NIL_CLASS],
    updatedAt: '2026-12-07T10:00:00.000Z',
  };

  const bundle = buildSitemapShards(taxonomyBundle);
  assert.deepEqual(
    bundle.manifest.map((m) => m.id),
    ['en-hubs', 'en-class-6', 'hi-hubs', 'hi-class-6', 'languages-hubs', 'languages-class-6'],
  );

  // Verify zero duplicate <loc> entries across every shard
  const allLocs: string[] = [];
  for (const entries of bundle.shardsById.values()) {
    for (const e of entries) allLocs.push(e.loc);
  }
  assert.equal(allLocs.length, new Set(allLocs).size);

  // Verify English lives at root `/` (no `/en` prefix) and book hreflang matches across translated slugs via bookCode
  const enHubs = bundle.shardsById.get('en-hubs') ?? [];
  assert.equal(enHubs[0].loc, 'https://ncert-ed.com/');
  assert.equal(enHubs[1].loc, 'https://ncert-ed.com/explore');
  assert.equal(enHubs[2].loc, 'https://ncert-ed.com/class-6');
  assert.equal(enHubs[3].loc, 'https://ncert-ed.com/class-6/science');
  assert.deepEqual(enHubs[3].alternates, [
    { hreflang: 'en', href: 'https://ncert-ed.com/class-6/science' },
    { hreflang: 'hi', href: 'https://ncert-ed.com/hi/class-6/vigyan' },
    { hreflang: 'x-default', href: 'https://ncert-ed.com/class-6/science' },
  ]);

  // Verify conceptKey reciprocal hreflang works even when Hindi has localized slugs
  const enClassEntries = bundle.shardsById.get('en-class-6') ?? [];
  assert.equal(enClassEntries.length, 5);
  const enOverview = enClassEntries[0];
  assert.equal(
    enOverview.loc,
    'https://ncert-ed.com/class-6/science/chapter-3-mindful-eating-a-path-to-a-healthy-body/overview',
  );
  assert.deepEqual(enOverview.alternates, [
    {
      hreflang: 'en',
      href: 'https://ncert-ed.com/class-6/science/chapter-3-mindful-eating-a-path-to-a-healthy-body/overview',
    },
    {
      hreflang: 'hi',
      href: 'https://ncert-ed.com/hi/class-6/vigyan/adhyay-3-uchit-aahar-swasth-sharir-ka-aadhar/overview',
    },
    {
      hreflang: 'x-default',
      href: 'https://ncert-ed.com/class-6/science/chapter-3-mindful-eating-a-path-to-a-healthy-body/overview',
    },
  ]);

  // Verify nil language subject lives ONCE at root with zero cross-medium hreflang
  const nilHubs = bundle.shardsById.get('languages-hubs') ?? [];
  assert.equal(nilHubs.length, 1);
  assert.equal(nilHubs[0].loc, 'https://ncert-ed.com/class-6/hindi-malhar');
  assert.equal(nilHubs[0].alternates, undefined);

  const nilChapters = bundle.shardsById.get('languages-class-6') ?? [];
  assert.equal(nilChapters.length, 5);
  assert.equal(nilChapters[0].loc, 'https://ncert-ed.com/class-6/hindi-malhar/chapter-1-matrubhumi/overview');
  assert.equal(nilChapters[0].alternates, undefined);

  const indexXml = renderSitemapIndexXml(bundle.manifest);
  assert.ok(indexXml.includes('https://ncert-ed.com/sitemaps/en-hubs.xml'));
  assert.ok(indexXml.includes('https://ncert-ed.com/sitemaps/hi-class-6.xml'));
  assert.ok(indexXml.includes('https://ncert-ed.com/sitemaps/languages-hubs.xml'));
  assert.equal(indexXml.includes('ta-'), false);

  const classXml = renderSitemapUrlsetXml(enClassEntries);
  assert.ok(classXml.includes('<image:image>'));
  assert.ok(classXml.includes('<image:loc>https://ncert-ed.com/og?'));
  assert.ok(classXml.includes('hreflang="hi"'));
  assert.equal(classXml.includes('hreflang="ta"'), false);
  assert.equal(classXml.includes('<priority>'), false);
  assert.equal(classXml.includes('<changefreq>'), false);
});

test('buildSitemapShards omits unpublished mediums cleanly', () => {
  const taxonomyBundle: SitemapTaxonomyBundle = {
    publishedMediums: ['en'],
    byMedium: new Map([['en', SAMPLE_LIVE_TAXONOMY]]),
    nilClasses: [],
    updatedAt: '2026-12-07T10:00:00.000Z',
  };

  const bundle = buildSitemapShards(taxonomyBundle);
  assert.deepEqual(
    bundle.manifest.map((m) => m.id),
    ['en-hubs', 'en-class-6'],
  );
  assert.equal(bundle.manifest[0].urlCount, 4); // /, /explore, /class-6, /class-6/science
  assert.equal(bundle.manifest[1].urlCount, 5); // 5 modules for chapter 3
  assert.equal(bundle.totalUrls, 9);

  const classXml = renderSitemapUrlsetXml(bundle.shardsById.get('en-class-6') ?? []);
  assert.equal(classXml.includes('hreflang="hi"'), false);
});

test('buildSitemapShards auto-paginates classes exceeding 5,000 URLs without truncation', () => {
  const chapters = Array.from({ length: 1250 }, (_, idx) => ({
    id: `ch_${idx + 1}`,
    chapterKey: `ch_${idx + 1}`,
    conceptKey: `cbse_class-10_science_science_ch${idx + 1}`,
    number: idx + 1,
    chapterSlug: `chapter-${idx + 1}`,
    title: `Topic ${idx + 1}`,
    shortDescription: '',
    estimatedMinutes: 15,
    quizCount: 20,
    availableTiers: ['foundation', 'board', 'competitive'] as const,
    medium: 'en' as const,
    classSlug: 'class-10',
    className: 'Class 10',
    subjectSlug: 'science',
    subjectName: 'Science',
    bookTitle: 'Science',
    updatedAt: idx === 1249 ? '2026-12-07T10:00:00.000Z' : '2026-11-01T00:00:00.000Z',
  }));

  const largeEnTax: TaxonomyDTO = {
    ...SAMPLE_LIVE_TAXONOMY,
    classes: [
      {
        ...SAMPLE_LIVE_TAXONOMY.classes[0],
        id: 'en_class-10',
        slug: 'class-10',
        gradeNumber: 10,
        name: 'Class 10',
        books: [
          {
            ...SAMPLE_LIVE_TAXONOMY.classes[0].books[0],
            id: 'en_class-10_science',
            chapters: chapters.map((c) => ({ ...c, availableTiers: [...c.availableTiers] })),
            chapterCount: chapters.length,
          },
        ],
      },
    ],
  };

  const taxonomyBundle: SitemapTaxonomyBundle = {
    publishedMediums: ['en'],
    byMedium: new Map([['en', largeEnTax]]),
    nilClasses: [],
    updatedAt: '2026-12-07T10:00:00.000Z',
  };

  const bundle = buildSitemapShards(taxonomyBundle, SITEMAP_SHARD_LIMIT);
  const classShards = bundle.manifest.filter((m) => m.id.startsWith('en-class-10'));
  assert.deepEqual(
    classShards.map((m) => [m.id, m.urlCount]),
    [
      ['en-class-10-1', 5000],
      ['en-class-10-2', 1250],
    ],
  );
  assert.equal(classShards[0].lastmod, '2026-11-01T00:00:00.000Z');
  assert.equal(classShards[1].lastmod, '2026-12-07T10:00:00.000Z');
  assert.equal(bundle.totalUrls, 4 + 6250);
});

test('robots.ts allows search & AI citation bots, blocks bulk AI training scrapers, and points to canonical sitemap index', () => {
  const config = robots();
  assert.equal(config.sitemap, 'https://ncert-ed.com/sitemap.xml');
  assert.ok(Array.isArray(config.rules));

  const allowRule = config.rules[0];
  const blockRule = config.rules[1];
  const allowedAgents = Array.isArray(allowRule.userAgent) ? allowRule.userAgent : [];
  const blockedAgents = Array.isArray(blockRule.userAgent) ? blockRule.userAgent : [];

  for (const bot of [
    'Googlebot',
    'Google-Extended',
    'Bingbot',
    'Applebot',
    'OAI-SearchBot',
    'ChatGPT-User',
    'Claude-SearchBot',
    'Claude-User',
    'PerplexityBot',
    'Perplexity-User',
    'Meta-ExternalFetcher',
  ]) {
    assert.ok(allowedAgents.includes(bot), `Expected ${bot} in allowed search/citation bots`);
  }

  for (const scraper of [
    'GPTBot',
    'ClaudeBot',
    'anthropic-ai',
    'Applebot-Extended',
    'Meta-ExternalAgent',
    'CCBot',
    'Bytespider',
  ]) {
    assert.ok(blockedAgents.includes(scraper), `Expected ${scraper} in blocked training scrapers`);
  }
  assert.deepEqual(blockRule.disallow, ['/']);
  const allowedDisallows = Array.isArray(allowRule.disallow) ? allowRule.disallow : [];
  assert.ok(allowedDisallows.includes('/*?quiz=*'));
});

test('buildSitemapShards omits unpublished module URLs and prevents cross-medium hreflang to missing modules', () => {
  const enPartial: TaxonomyDTO = {
    ...SAMPLE_LIVE_TAXONOMY,
    classes: [
      {
        ...SAMPLE_LIVE_TAXONOMY.classes[0],
        books: [
          {
            ...SAMPLE_LIVE_TAXONOMY.classes[0].books[0],
            chapters: [
              {
                ...SAMPLE_LIVE_TAXONOMY.classes[0].books[0].chapters[0],
                availableModules: ['overview', 'notes', 'quiz'],
              },
            ],
          },
        ],
      },
    ],
  };

  const hiPartial: TaxonomyDTO = {
    ...SAMPLE_HI_TAXONOMY,
    classes: [
      {
        ...SAMPLE_HI_TAXONOMY.classes[0],
        books: [
          {
            ...SAMPLE_HI_TAXONOMY.classes[0].books[0],
            chapters: [
              {
                ...SAMPLE_HI_TAXONOMY.classes[0].books[0].chapters[0],
                availableModules: ['overview', 'notes'], // quiz intentionally unpublished in Hindi
              },
            ],
          },
        ],
      },
    ],
  };

  const bundle = buildSitemapShards({
    publishedMediums: ['en', 'hi'],
    byMedium: new Map([
      ['en', enPartial],
      ['hi', hiPartial],
    ]),
    nilClasses: [],
    updatedAt: '2026-12-07T10:00:00.000Z',
  });

  const enEntries = bundle.shardsById.get('en-class-6') ?? [];
  const hiEntries = bundle.shardsById.get('hi-class-6') ?? [];
  assert.equal(enEntries.length, 3);
  assert.equal(hiEntries.length, 2);

  // Overview exists in both -> reciprocal alternates emitted
  const enOverview = enEntries.find((e) => e.loc.endsWith('/overview'));
  assert.equal(enOverview?.alternates?.length, 3);

  // Quiz exists ONLY in English -> must NOT emit hreflang pointing to 404 Hindi quiz
  const enQuiz = enEntries.find((e) => e.loc.endsWith('/quiz'));
  assert.equal(enQuiz?.alternates, undefined);
});

test('buildIndexNowPayload validates key, canonicalizes site paths, and drops foreign hosts', () => {
  assert.equal(buildIndexNowPayload(['/class-6'], 'short'), null);
  const payload = buildIndexNowPayload(
    [
      '/class-6/science/',
      'https://ncert-ed.com/class-6/science',
      'https://evil.example.com/phishing',
      '/hi/class-6/vigyan',
    ],
    'ncert-ed-indexnow-key-2026',
  );
  assert.ok(payload);
  assert.equal(payload.host, 'ncert-ed.com');
  assert.equal(payload.keyLocation, 'https://ncert-ed.com/indexnow-key.txt');
  assert.deepEqual(payload.urlList, [
    'https://ncert-ed.com/class-6/science',
    'https://ncert-ed.com/hi/class-6/vigyan',
  ]);
});

test('inferFromSubject, resolveContentHtmlLang, and getContentLocaleMeta resolve nil language subjects accurately', () => {
  assert.equal(inferFromSubject('English'), 'en');
  assert.equal(inferFromSubject('Hindi'), 'hi');
  assert.equal(inferFromSubject('hindi-malhar'), 'hi');
  assert.equal(inferFromSubject('Sanskrit'), 'sa');
  assert.equal(inferFromSubject('Deepakam Sanskrit'), 'sa');
  assert.equal(inferFromSubject('Urdu'), 'ur');
  assert.equal(inferFromSubject('Tamil'), 'ta');
  assert.equal(inferFromSubject('Unknown Subject'), 'en');

  // Explicit contentLanguage wins over everything
  assert.equal(
    resolveContentHtmlLang({
      contentLanguage: 'sa',
      medium: 'nil',
      subjectGeneric: 'Hindi',
    }),
    'sa',
  );
  // Non-nil medium is preserved when contentLanguage is absent
  assert.equal(
    resolveContentHtmlLang({
      medium: 'hi',
      subjectGeneric: 'Science',
    }),
    'hi',
  );
  // nil medium infers from subjectGeneric -> subjectName -> subjectSlug
  assert.equal(
    resolveContentHtmlLang({
      medium: 'nil',
      subjectGeneric: 'English',
    }),
    'en',
  );
  assert.equal(
    resolveContentHtmlLang({
      medium: 'nil',
      subjectSlug: 'hindi-malhar',
    }),
    'hi',
  );
  assert.equal(
    resolveContentHtmlLang({
      medium: 'nil',
      subjectGeneric: 'Sanskrit',
    }),
    'sa',
  );

  const saMeta = getContentLocaleMeta('sa');
  assert.equal(saMeta.htmlLang, 'sa');
  assert.equal(saMeta.locale, 'sa-IN');
  assert.equal(saMeta.ogLocale, 'sa_IN');
  assert.equal(saMeta.dir, 'ltr');

  const urMeta = getContentLocaleMeta('ur');
  assert.equal(urMeta.htmlLang, 'ur');
  assert.equal(urMeta.locale, 'ur-IN');
  assert.equal(urMeta.ogLocale, 'ur_IN');
  assert.equal(urMeta.dir, 'rtl');
});

test('sitemap XML headers enforce stale-if-error on CDN-Cache-Control and fallback preserves LKG bundle on outage', async () => {
  assert.equal(SITEMAP_XML_RESPONSE_HEADERS['Content-Type'], 'application/xml; charset=utf-8');
  assert.ok(SITEMAP_XML_RESPONSE_HEADERS['Cache-Control'].includes('stale-if-error='));
  assert.ok(SITEMAP_XML_RESPONSE_HEADERS['CDN-Cache-Control'].includes('stale-if-error='));

  resetLastKnownGoodSitemapBundle();

  const taxonomyBundle: SitemapTaxonomyBundle = {
    publishedMediums: ['en'],
    byMedium: new Map([['en', SAMPLE_LIVE_TAXONOMY]]),
    nilClasses: [],
    updatedAt: '2026-12-07T10:00:00.000Z',
  };

  // 1. Cold start outage with no LKG returns null
  const coldFailure = await resolveSitemapBundleWithFallback(async () => {
    throw new Error('Transient Firestore 503');
  });
  assert.equal(coldFailure, null);

  // 2. Successful fetch populates LKG snapshot
  const live = await resolveSitemapBundleWithFallback(async () => taxonomyBundle);
  assert.ok(live && live.manifest.length === 2);

  // 3. Subsequent transient upstream failure falls back seamlessly to LKG snapshot
  const recovered = await resolveSitemapBundleWithFallback(async () => {
    throw new Error('Transient Firestore timeout');
  });
  assert.ok(recovered && recovered.manifest.length === 2);
  assert.equal(recovered.totalUrls, live.totalUrls);

  // 4. Subsequent empty upstream response also preserves LKG snapshot
  const recoveredFromEmpty = await resolveSitemapBundleWithFallback(async () => ({
    publishedMediums: [],
    byMedium: new Map(),
    nilClasses: [],
    updatedAt: '2026-12-07T10:00:00.000Z',
  }));
  assert.ok(recoveredFromEmpty && recoveredFromEmpty.manifest.length === 2);

  resetLastKnownGoodSitemapBundle();
});

test('isIndexNowEligiblePath blocks private, noindex, legacy alias, /en, and query URLs', () => {
  assert.equal(isIndexNowEligiblePath('/').eligible, true);
  assert.equal(isIndexNowEligiblePath('/class-10/science/ch-1/overview').eligible, true);
  assert.equal(isIndexNowEligiblePath('/hi/class-6/vigyan/adhyay-3/notes').eligible, true);

  for (const blocked of [
    '/en',
    '/en/class-6',
    '/progress',
    '/profile',
    '/saved',
    '/hi/progress',
    '/hi/saved',
    '/api/revalidate',
    '/sitemap.xml',
    '/sitemaps/en-hubs.xml',
    '/robots.txt',
    '/indexnow-key.txt',
    '/og',
    '/class-6/science/',
    '/Class-6/science',
    '/class-6/science?tier=board',
    '/class-6/science/ch-1',
    '/hi/class-6/vigyan/adhyay-1',
    '/class-6/science/ch-1/revision-notes',
    '/hi/class-6/vigyan/adhyay-1/mcq-quiz',
    '//evil.example.com/path',
  ]) {
    assert.equal(
      isIndexNowEligiblePath(blocked).eligible,
      false,
      `Expected ${blocked} to be excluded from IndexNow`,
    );
  }
});

test('maskIndexNowKey and parseRetryAfterMs handle edge cases safely', () => {
  assert.equal(maskIndexNowKey('short'), '****');
  assert.equal(maskIndexNowKey('abcd1234efgh5678'), 'abcd…5678');
  assert.equal(parseRetryAfterMs('120'), 120_000);
  assert.equal(parseRetryAfterMs('0'), undefined);
  assert.equal(parseRetryAfterMs('invalid'), undefined);
});

test('selectSmartBatch enforces delta-only filtering, per-URL cooldown, rolling 24h cap, and cold-start guard', () => {
  const nowMs = Date.parse('2026-12-22T12:00:00.000Z');
  const recentIso = '2026-12-21T12:00:00.000Z'; // 1 day ago
  const oldIso = '2026-11-01T00:00:00.000Z'; // > 7 days ago
  const olderIso = '2026-12-10T00:00:00.000Z';

  const candidates: IndexNowCandidate[] = [
    {
      url: 'https://ncert-ed.com/',
      pathname: '/',
      lastmod: recentIso,
      lastmodMs: Date.parse(recentIso),
      isHub: true,
    },
    {
      url: 'https://ncert-ed.com/class-10/science/ch-1/overview',
      pathname: '/class-10/science/ch-1/overview',
      lastmod: recentIso,
      lastmodMs: Date.parse(recentIso),
      isHub: false,
    },
    {
      url: 'https://ncert-ed.com/class-10/science/ch-2/notes',
      pathname: '/class-10/science/ch-2/notes',
      lastmod: oldIso,
      lastmodMs: Date.parse(oldIso),
      isHub: false,
    },
  ];

  // 1. Cold-start auto boot without Firestore ledger skips old backlog URLs (>7d)
  const coldState: Pick<
    IndexNowRuntimeState,
    'policy' | 'ledger' | 'dailyEvents' | 'priorityQueue' | 'firestoreHydrated'
  > = {
    policy: { enabled: true, batchSize: 25, dailyLimit: 150, minIntervalMinutes: 30, urlCooldownHours: 24 },
    ledger: {},
    dailyEvents: [],
    priorityQueue: [],
    firestoreHydrated: false,
  };
  const coldSelection = selectSmartBatch(candidates, coldState, { nowMs, trigger: 'auto' });
  assert.equal(coldSelection.selected.length, 2);
  assert.equal(coldSelection.skippedColdStartOld, 1);
  // Hub prioritized over chapter at equal lastmod
  assert.equal(coldSelection.selected[0].pathname, '/');

  // 2. Unchanged URLs skipped; recently submitted modified URL hits 24h cooldown
  const homeHash = hashIndexNowUrl('https://ncert-ed.com/');
  const ch1Hash = hashIndexNowUrl('https://ncert-ed.com/class-10/science/ch-1/overview');
  const hydratedState: typeof coldState = {
    ...coldState,
    firestoreHydrated: true,
    ledger: {
      // Exact same lastmod -> unchanged
      [homeHash]: { l: recentIso, s: olderIso },
      // Older lastmod, but submitted only 2h ago -> cooldown
      [ch1Hash]: { l: olderIso, s: '2026-12-22T10:00:00.000Z' },
    },
  };
  const deltaSelection = selectSmartBatch(candidates, hydratedState, { nowMs, trigger: 'auto' });
  assert.equal(deltaSelection.skippedUnchanged, 1);
  assert.equal(deltaSelection.skippedCooldown, 1);
  assert.deepEqual(
    deltaSelection.selected.map((c) => c.pathname),
    ['/class-10/science/ch-2/notes'],
  );

  // 3. Rolling 24h daily cap stops submissions cleanly
  const cappedState: typeof coldState = {
    ...coldState,
    firestoreHydrated: true,
    policy: { ...coldState.policy, dailyLimit: 10 },
    dailyEvents: [
      { at: nowMs - 25 * 60 * 60 * 1000, count: 10 }, // Expired (>24h ago)
      { at: nowMs - 2 * 60 * 60 * 1000, count: 9 }, // Counts -> only 1 left
    ],
  };
  assert.equal(countSubmittedLast24h(cappedState.dailyEvents, nowMs), 9);
  const cappedSelection = selectSmartBatch(candidates, cappedState, { nowMs, trigger: 'manual' });
  assert.equal(cappedSelection.remainingDailyQuota, 1);
  assert.equal(cappedSelection.selected.length, 1);
  assert.equal(cappedSelection.skippedDailyCap, 2);
});

test('sanitizePolicyConfig, computeBackoffMs, and applySubmissionOutcome enforce safe non-aggressive bounds', () => {
  const clamped = sanitizePolicyConfig({
    enabled: true,
    batchSize: 10000,
    dailyLimit: 999999,
    minIntervalMinutes: 0,
    urlCooldownHours: 1,
  });
  assert.equal(clamped.batchSize, INDEXNOW_POLICY_BOUNDS.maxBatchSize);
  assert.equal(clamped.dailyLimit, INDEXNOW_POLICY_BOUNDS.maxDailyLimit);
  assert.equal(clamped.minIntervalMinutes, INDEXNOW_POLICY_BOUNDS.minIntervalMinutes);
  assert.equal(clamped.urlCooldownHours, INDEXNOW_POLICY_BOUNDS.minUrlCooldownHours);

  // Backoff rules
  assert.equal(computeBackoffMs(403, 1), 12 * 60 * 60 * 1000);
  assert.equal(computeBackoffMs(422, 1), 12 * 60 * 60 * 1000);
  assert.equal(computeBackoffMs(429, 1, 8 * 60 * 60 * 1000), 8 * 60 * 60 * 1000);
  assert.equal(computeBackoffMs(503, 1), 15 * 60 * 1000);
  assert.equal(computeBackoffMs(503, 2), 30 * 60 * 1000);

  const baseState: IndexNowRuntimeState = {
    policy: clamped,
    firestoreHydrated: true,
    ledger: {},
    dailyEvents: [],
    priorityQueue: ['/class-10/science'],
    lastRunAt: null,
    lastSuccessAt: null,
    lastManualRunAt: null,
    pausedUntil: null,
    consecutiveErrors: 0,
    lastErrorReason: null,
    lastPreflightOk: true,
    lastPreflightAt: null,
    recentLogs: [],
  };

  const attempted: IndexNowCandidate[] = [
    {
      url: 'https://ncert-ed.com/class-10/science',
      pathname: '/class-10/science',
      lastmod: '2026-12-22T08:00:00.000Z',
      lastmodMs: Date.parse('2026-12-22T08:00:00.000Z'),
      isHub: true,
    },
  ];
  const afterSuccess = applySubmissionOutcome(baseState, {
    trigger: 'auto',
    attempted,
    nowMs: Date.parse('2026-12-22T12:00:00.000Z'),
    result: {
      submitted: true,
      status: 200,
      urlCount: 1,
      submittedUrls: ['https://ncert-ed.com/class-10/science'],
      reason: 'Accepted by IndexNow',
    },
  });
  assert.equal(afterSuccess.consecutiveErrors, 0);
  assert.equal(afterSuccess.pausedUntil, null);
  assert.equal(afterSuccess.priorityQueue.length, 0);
  assert.equal(afterSuccess.recentLogs.length, 1);
  assert.equal(Object.keys(afterSuccess.ledger).length, 1);

  const after429 = applySubmissionOutcome(afterSuccess, {
    trigger: 'auto',
    attempted,
    nowMs: Date.parse('2026-12-22T12:30:00.000Z'),
    result: {
      submitted: false,
      status: 429,
      urlCount: 0,
      reason: 'Rate limited',
    },
  });
  assert.equal(after429.consecutiveErrors, 1);
  assert.ok(after429.pausedUntil);
  assert.equal(after429.lastErrorReason, 'Rate limited');
});



