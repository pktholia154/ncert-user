import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_URL,
  getCanonicalUrl,
  getHreflangAlternates,
  buildOgImageUrl,
  stripMarkdown,
  sanitizeMetaTitle,
  sanitizeMetaDescription,
  serializeJsonLd,
  buildHomeJsonLd,
  buildModuleJsonLd,
} from './structured-data';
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
} from '../data/firestore-reader';
import {
  buildSitemapShards,
  renderSitemapIndexXml,
  renderSitemapUrlsetXml,
  SITEMAP_SHARD_LIMIT,
} from './sitemap';
import robots from '../../app/robots';
import type { ChapterFullDTO, TaxonomyDTO } from '../types/curriculum';

const SAMPLE_LIVE_TAXONOMY: TaxonomyDTO = {
  medium: 'en',
  label: 'English Medium',
  nativeLabel: 'English Medium',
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

test('getCanonicalUrl normalizes root, strips trailing slashes, and locks canonical host', () => {
  assert.equal(DEFAULT_SITE_URL, 'https://ncert-ed.com');
  assert.equal(getCanonicalUrl('/'), 'https://ncert-ed.com/en');
  assert.equal(getCanonicalUrl('/en/class-6/'), 'https://ncert-ed.com/en/class-6');
  assert.equal(getCanonicalUrl('hi/class-6/science'), 'https://ncert-ed.com/hi/class-6/science');
});

test('getHreflangAlternates emits only confirmed reciprocal locales', () => {
  const both = getHreflangAlternates('/class-6/science', ['en', 'hi']);
  assert.match(both.en, /\/en\/class-6\/science$/);
  assert.match(both.hi, /\/hi\/class-6\/science$/);
  assert.equal(both['x-default'], both.en);

  const enOnly = getHreflangAlternates('/class-6/science', ['en']);
  assert.match(enOnly.en, /\/en\/class-6\/science$/);
  assert.equal(enOnly.hi, undefined);
  assert.equal(enOnly['x-default'], enOnly.en);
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

test('buildHomeJsonLd and buildModuleJsonLd emit LearningResource with author & reviewedBy (no deprecated Quiz)', () => {
  const homeGraph = buildHomeJsonLd(SAMPLE_LIVE_TAXONOMY, [{ name: 'Home', href: '/en' }]);
  assert.equal(homeGraph['@context'], 'https://schema.org');
  assert.ok(Array.isArray(homeGraph['@graph']));
  assert.ok(homeGraph['@graph'].some((n) => n['@type'] === 'BreadcrumbList'));
  assert.ok(homeGraph['@graph'].some((n) => n['@type'] === 'ItemList'));

  const chSummary = SAMPLE_LIVE_TAXONOMY.classes[0].books[0].chapters[0];
  const fullChapter: ChapterFullDTO = {
    ...chSummary,
    reviewer: {
      name: 'Manu Bala',
      authorName: 'Pardeep Tholia',
      credentials: 'CBSE Curriculum Reviewer',
      institution: 'NCERT+ Editorial Panel',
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
    { name: 'Home', href: '/en' },
    { name: 'Class 6', href: '/en/class-6' },
  ]);
  assert.equal(quizGraph['@graph'].some((n) => n['@type'] === 'Quiz'), false);
  const resource = quizGraph['@graph'].find((n) => n['@type'] === 'LearningResource') as Record<
    string,
    unknown
  >;
  assert.ok(resource);
  assert.equal((resource.author as Record<string, unknown>)?.name, 'Pardeep Tholia');
  assert.equal((resource.reviewedBy as Record<string, unknown>)?.name, 'Manu Bala');
  assert.equal(resource.isAccessibleForFree, true);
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
  assert.equal(resolveRouteRegistryEntry('/en/archived-2019-syllabus'), null);

  const liveRegistry = [
    { fromPath: '/class-6/science', toPath: '/en/class-6/science', statusCode: 301 as const },
    { fromPath: '/en/removed-chapter', statusCode: 410 as const },
  ];

  const r301 = resolveRouteRegistryEntry('/class-6/science/', liveRegistry);
  assert.equal(r301?.statusCode, 301);
  assert.equal(r301?.toPath, '/en/class-6/science');

  const r410 = resolveRouteRegistryEntry('/en/removed-chapter', liveRegistry);
  assert.equal(r410?.statusCode, 410);

  assert.equal(resolveRouteRegistryEntry('/en/class-6/science', liveRegistry), null);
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

test('buildSitemapShards organizes semantic shards, omits empty mediums, and emits clean XML', () => {
  const emptyHi: TaxonomyDTO = {
    medium: 'hi',
    label: 'Hindi Medium',
    nativeLabel: 'हिन्दी माध्यम',
    locale: 'hi-IN',
    source: 'firestore-default',
    updatedAt: '2026-01-01T00:00:00.000Z',
    stats: { classes: 0, books: 0, chapters: 0, quizzes: 0 },
    classes: [],
  };

  const bundle = buildSitemapShards(SAMPLE_LIVE_TAXONOMY, emptyHi);
  assert.deepEqual(
    bundle.manifest.map((m) => m.id),
    ['en-hubs', 'en-class-6'],
  );
  assert.equal(bundle.manifest[0].urlCount, 3); // /en, /en/class-6, /en/class-6/science
  assert.equal(bundle.manifest[1].urlCount, 5); // 5 modules for chapter 3
  assert.equal(bundle.totalUrls, 8);

  const indexXml = renderSitemapIndexXml(bundle.manifest);
  assert.ok(indexXml.includes('https://ncert-ed.com/sitemaps/en-hubs.xml'));
  assert.ok(indexXml.includes('https://ncert-ed.com/sitemaps/en-class-6.xml'));
  assert.equal(indexXml.includes('hi-'), false);

  const classXml = renderSitemapUrlsetXml(bundle.shardsById.get('en-class-6') ?? []);
  assert.ok(classXml.includes('<image:image>'));
  assert.ok(classXml.includes('<image:loc>https://ncert-ed.com/og?'));
  assert.equal(classXml.includes('<priority>'), false);
  assert.equal(classXml.includes('<changefreq>'), false);
  assert.equal(classXml.includes('hreflang="hi"'), false);
});

test('buildSitemapShards auto-paginates classes exceeding 5,000 URLs without truncation', () => {
  const chapters = Array.from({ length: 1250 }, (_, idx) => ({
    id: `ch_${idx + 1}`,
    chapterKey: `ch_${idx + 1}`,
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

  const emptyHi: TaxonomyDTO = {
    ...SAMPLE_LIVE_TAXONOMY,
    medium: 'hi',
    classes: [],
  };

  const bundle = buildSitemapShards(largeEnTax, emptyHi, SITEMAP_SHARD_LIMIT);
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
  assert.equal(bundle.totalUrls, 3 + 6250);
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
    'Applebot-Extended',
    'Meta-ExternalAgent',
    'CCBot',
    'Bytespider',
  ]) {
    assert.ok(blockedAgents.includes(scraper), `Expected ${scraper} in blocked training scrapers`);
  }
  assert.deepEqual(blockRule.disallow, ['/']);
});
