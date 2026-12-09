import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { ArrowLeft, ArrowRight, Clock, FileDown } from 'lucide-react';
import { AppShell } from '@/components/organisms/AppShell';
import {
  ContentBlockRenderer,
  extractTocItems,
} from '@/components/organisms/ContentBlockRenderer';
import {
  CollapsibleToc,
  ModuleStickyTabs,
} from '@/components/organisms/ModuleReaderControls';
import { QuizRunner } from '@/components/organisms/QuizRunner';
import {
  extractQuizTocItems,
  QuizSeoQuestionBank,
} from '@/components/organisms/QuizSeoQuestionBank';
import { JsonLdScript } from '@/components/atoms/JsonLdScript';
import { Breadcrumbs } from '@/components/molecules/Breadcrumbs';
import { ReviewerBadge } from '@/components/molecules/ReviewerBadge';
import {
  buildAppNavContext,
  getAvailableMediumsForRoute,
  getChapterFull,
  isValidMedium,
  lookupLiveRouteRegistryDoc,
  normalizeModuleSlug,
} from '@/lib/data/firestore-reader';
import {
  buildModuleJsonLd,
  buildOgImageUrl,
  formatModuleLabel,
  getCanonicalUrl,
  getHreflangAlternates,
  sanitizeMetaDescription,
  sanitizeMetaTitle,
  SITE_NAME,
} from '@/lib/seo/structured-data';

export const revalidate = 300;

interface ModuleParams {
  medium: string;
  classSlug: string;
  subjectSlug: string;
  chapterSlug: string;
  module: string;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<ModuleParams>;
}): Promise<Metadata> {
  const { medium, classSlug, subjectSlug, chapterSlug, module: rawModule } = await params;
  const moduleSlug = normalizeModuleSlug(rawModule);
  if (!isValidMedium(medium) || !moduleSlug) {
    return { title: 'Not Found', robots: { index: false, follow: false } };
  }

  const data = await getChapterFull(medium, classSlug, subjectSlug, chapterSlug);
  if (!data) {
    return { title: 'Chapter Not Found', robots: { index: false, follow: false } };
  }

  const { taxonomy, chapter } = data;
  const availableMediums = await getAvailableMediumsForRoute(
    { type: 'chapter', classSlug, subjectSlug, chapterSlug },
    taxonomy,
  );
  const moduleLabel = formatModuleLabel(moduleSlug);
  const seoMeta = chapter.moduleSeo?.[moduleSlug];

  const fallbackTitle = `${chapter.title} — ${moduleLabel} (${chapter.className} ${chapter.subjectName})`;
  const title = sanitizeMetaTitle(seoMeta?.metaTitle, fallbackTitle, {
    className: chapter.className,
  });

  const fallbackDescription =
    moduleSlug === 'overview'
      ? `${moduleLabel} for NCERT ${chapter.className} ${chapter.subjectName} Chapter ${chapter.number}: ${chapter.title}. ${chapter.shortDescription}`
      : `${moduleLabel} for NCERT ${chapter.className} ${chapter.subjectName} (${chapter.bookTitle}) Chapter ${chapter.number}: ${chapter.title}.`;
  const description = sanitizeMetaDescription(seoMeta?.metaDescription, fallbackDescription);

  const canonicalUrl = getCanonicalUrl(
    `/${medium}/${classSlug}/${subjectSlug}/${chapterSlug}/${moduleSlug}`,
  );
  const fullTitle = `${title} | ${SITE_NAME}`;
  const ogImageUrl = buildOgImageUrl({
    title,
    subtitle: description,
    badge: `${chapter.className} ${chapter.subjectName} · ${moduleLabel}`,
  });

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
      languages: getHreflangAlternates(
        `/${classSlug}/${subjectSlug}/${chapterSlug}/${moduleSlug}`,
        availableMediums,
      ),
    },
    openGraph: {
      title: fullTitle,
      description,
      url: canonicalUrl,
      locale: taxonomy.locale,
      type: 'article',
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: fullTitle,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function ModuleReaderPage({
  params,
}: {
  params: Promise<ModuleParams>;
}) {
  const { medium, classSlug, subjectSlug, chapterSlug, module: rawModule } = await params;

  if (!isValidMedium(medium)) {
    notFound();
  }

  const moduleSlug = normalizeModuleSlug(rawModule);
  if (!moduleSlug) {
    notFound();
  }

  // Canonicalize DB alias slugs (`revision-notes`, `ncert-solutions`, `mcq-quiz`) via 308 permanent redirect
  if (rawModule !== moduleSlug) {
    permanentRedirect(`/${medium}/${classSlug}/${subjectSlug}/${chapterSlug}/${moduleSlug}`);
  }

  const data = await getChapterFull(medium, classSlug, subjectSlug, chapterSlug);
  if (!data) {
    const regEntry =
      (await lookupLiveRouteRegistryDoc(
        `/${medium}/${classSlug}/${subjectSlug}/${chapterSlug}/${moduleSlug}`,
      )) ??
      (await lookupLiveRouteRegistryDoc(
        `/${medium}/${classSlug}/${subjectSlug}/${chapterSlug}`,
      ));
    if (regEntry?.statusCode === 301 && regEntry.toPath) {
      permanentRedirect(regEntry.toPath);
    }
    notFound();
  }

  const { taxonomy, classItem, book, chapter, prevChapter, nextChapter } = data;
  const navContext = await buildAppNavContext(taxonomy);
  const isHi = medium === 'hi';
  const moduleLabel = formatModuleLabel(moduleSlug);
  const seoMeta = chapter.moduleSeo?.[moduleSlug];
  const h1Text = seoMeta?.h1 || `${chapter.title}: ${moduleLabel}`;

  const breadcrumbs = [
    { name: isHi ? 'होम' : 'Home', href: `/${medium}` },
    { name: classItem.name, href: `/${medium}/${classItem.slug}` },
    { name: book.title, href: `/${medium}/${classItem.slug}/${book.slug}` },
    {
      name: `Ch ${chapter.number}: ${chapter.title}`,
      href: `/${medium}/${classItem.slug}/${book.slug}/${chapter.chapterSlug}/${moduleSlug}`,
    },
  ];

  const jsonLd = buildModuleJsonLd(chapter, taxonomy.locale, moduleSlug, breadcrumbs);

  const activeBlocks = moduleSlug === 'quiz' ? [] : chapter.modules[moduleSlug];
  const tocItems =
    moduleSlug === 'quiz'
      ? extractQuizTocItems(chapter.title, chapter.quizSets, chapter.quizQuestions)
      : extractTocItems(activeBlocks);

  return (
    <AppShell medium={medium} navContext={navContext}>
      <JsonLdScript id="module-jsonld" data={jsonLd} />

      {/* Sticky Module-Switcher Tabs + Bookmark / Mark Done Actions */}
      <ModuleStickyTabs
        medium={medium}
        classSlug={classItem.slug}
        className={classItem.name}
        subjectSlug={book.slug}
        subjectName={book.subjectName}
        chapterSlug={chapter.chapterSlug}
        chapterKey={chapter.chapterKey}
        chapterTitle={chapter.title}
        activeModule={moduleSlug}
      />

      <div className="mx-auto max-w-6xl px-3 sm:px-5 pt-3 sm:pt-5 pb-6 sm:pb-10">
        <Breadcrumbs items={breadcrumbs} />

        {/* Compact Chapter Module H1 Header */}
        <header className="pb-3 sm:pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            <span className="font-sans font-semibold text-indigo-700 dark:text-indigo-300">
              {classItem.name} · {book.subjectName}
            </span>
            <span aria-hidden="true">·</span>
            <span>Ch {chapter.number}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {chapter.estimatedMinutes} min
            </span>
          </div>

          <h1 className="mt-1 text-[20px] sm:text-[26px] leading-[1.22] tracking-[-0.025em] font-bold text-slate-900 dark:text-white">
            {h1Text}
          </h1>
          {chapter.shortDescription && (
            <p className="sr-only">{chapter.shortDescription}</p>
          )}

          {moduleSlug === 'overview' && chapter.sourcePdf?.downloadUrl && (
            <div className="mt-2.5">
              <a
                href={chapter.sourcePdf.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-600"
              >
                <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Official NCERT PDF
                  {chapter.sourcePdf.pageCount ? ` (${chapter.sourcePdf.pageCount}p)` : ''}
                </span>
              </a>
            </div>
          )}
        </header>

        {/* Two-Column Reader Layout: Main Content + Sticky Collapsible TOC */}
        <div className="mt-4 sm:mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-7 items-start">
          <article className="lg:col-span-8 min-w-0 space-y-5 sm:space-y-6">
            {moduleSlug === 'quiz' ? (
              <QuizRunner
                chapterKey={chapter.chapterKey}
                chapterTitle={chapter.title}
                quizSets={chapter.quizSets}
                questions={chapter.quizQuestions}
                notesHref={`/${medium}/${classItem.slug}/${book.slug}/${chapter.chapterSlug}/notes`}
                solutionsHref={`/${medium}/${classItem.slug}/${book.slug}/${chapter.chapterSlug}/solutions`}
              >
                <QuizSeoQuestionBank
                  chapterTitle={chapter.title}
                  quizSets={chapter.quizSets}
                  questions={chapter.quizQuestions}
                />
              </QuizRunner>
            ) : activeBlocks.length > 0 ? (
              <ContentBlockRenderer blocks={activeBlocks} />
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                This module has not been published for this chapter yet.
              </div>
            )}

            {/* E-E-A-T Academic Reviewer Verification Badge */}
            <div>
              <ReviewerBadge reviewer={chapter.reviewer} moduleLabel={moduleLabel} />
            </div>

            {/* Prev / Next Chapter Navigation */}
            <nav
              aria-label="Chapter sequence navigation"
              className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3"
            >
              {prevChapter ? (
                <Link
                  href={`/${medium}/${classItem.slug}/${book.slug}/${prevChapter.chapterSlug}/${moduleSlug}`}
                  className="group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-indigo-700"
                >
                  <ArrowLeft
                    className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      Previous Chapter
                    </p>
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      Ch {prevChapter.number}: {prevChapter.title}
                    </p>
                  </div>
                </Link>
              ) : (
                <div className="hidden sm:block" />
              )}

              {nextChapter ? (
                <Link
                  href={`/${medium}/${classItem.slug}/${book.slug}/${nextChapter.chapterSlug}/${moduleSlug}`}
                  className="group flex items-center justify-end gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-right transition-colors hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-indigo-700"
                >
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      Next Chapter
                    </p>
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      Ch {nextChapter.number}: {nextChapter.title}
                    </p>
                  </div>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400"
                    aria-hidden="true"
                  />
                </Link>
              ) : (
                <Link
                  href={`/${medium}/${classItem.slug}/${book.slug}`}
                  className="group flex items-center justify-end gap-2.5 rounded-xl border border-slate-200 bg-white p-3 text-right transition-colors hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-indigo-700"
                >
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      Back to Syllabus
                    </p>
                    <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      All {book.title} Chapters
                    </p>
                  </div>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400"
                    aria-hidden="true"
                  />
                </Link>
              )}
            </nav>
          </article>

          {/* Right Rail: Collapsible TOC + Chapter Directory */}
          <aside className="lg:col-span-4 lg:sticky lg:top-26 space-y-3.5 sm:space-y-4">
            <CollapsibleToc items={tocItems} />

            <div
              data-nosnippet="true"
              className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
            >
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {book.title} Chapters
              </p>
              <ul className="mt-2 space-y-0.5">
                {book.chapters.map((ch) => {
                  const isCurrent = ch.chapterSlug === chapter.chapterSlug;
                  return (
                    <li key={ch.chapterKey}>
                      <Link
                        href={`/${medium}/${classItem.slug}/${book.slug}/${ch.chapterSlug}/${moduleSlug}`}
                        className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors ${
                          isCurrent
                            ? 'bg-indigo-50 font-semibold text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
                        }`}
                      >
                        <span className="font-mono-num shrink-0 w-5">
                          {String(ch.number).padStart(2, '0')}
                        </span>
                        <span className="truncate">{ch.title}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
