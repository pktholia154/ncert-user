import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SITE_URL,
  getCanonicalUrl,
  getHreflangAlternates,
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

test('getCanonicalUrl normalizes root and strips trailing slashes', () => {
  assert.equal(DEFAULT_SITE_URL, 'https://ncert-ed.com');
  assert.match(getCanonicalUrl('/'), /\/en$/);
  assert.match(getCanonicalUrl('/en/class-6/'), /\/en\/class-6$/);
  assert.match(getCanonicalUrl('hi/class-6/science'), /\/hi\/class-6\/science$/);
});

test('getHreflangAlternates returns en, hi, and x-default alternates', () => {
  const alts = getHreflangAlternates('/class-6/science');
  assert.match(alts.en, /\/en\/class-6\/science$/);
  assert.match(alts.hi, /\/hi\/class-6\/science$/);
  assert.equal(alts['x-default'], alts.en);
});

test('serializeJsonLd escapes script breakout `<` characters', () => {
  const safe = serializeJsonLd({ name: '</script><script>alert(1)</script>' });
  assert.equal(safe.includes('<'), false);
  assert.equal(safe.includes('\\u003c'), true);
});

test('buildHomeJsonLd and buildModuleJsonLd emit connected @graph nodes', () => {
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
        prompt: 'What does annena jatani jivanti mean?',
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
  assert.ok(quizGraph['@graph'].some((n) => n['@type'] === 'Quiz'));
});

test('searchCurriculum ranks real chapter matches accurately', () => {
  const index = buildSearchIndex(SAMPLE_LIVE_TAXONOMY);
  const hits = searchCurriculum(index, 'Mindful Eating');
  assert.ok(hits.length > 0);
  assert.equal(hits[0].chapterSlug, 'chapter-3-mindful-eating-a-path-to-a-healthy-body');
  assert.equal(hits[0].classSlug, 'class-6');
});

test('resolveRouteRegistryEntry handles 301 redirects and 410 tombstones', () => {
  const r301 = resolveRouteRegistryEntry('/class-6/science/');
  assert.equal(r301?.statusCode, 301);
  assert.equal(r301?.toPath, '/en/class-6/science');

  const r410 = resolveRouteRegistryEntry('/en/archived-2019-syllabus');
  assert.equal(r410?.statusCode, 410);

  assert.equal(resolveRouteRegistryEntry('/en/class-6/science'), null);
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
