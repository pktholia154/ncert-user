import React from 'react';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { AppShell } from '@/components/organisms/AppShell';
import { GeneratedEmblem } from '@/components/atoms/GeneratedEmblem';
import { JsonLdScript } from '@/components/atoms/JsonLdScript';
import { Breadcrumbs } from '@/components/molecules/Breadcrumbs';
import { ChapterRow } from '@/components/molecules/ChapterRow';
import {
  buildAppNavContext,
  getAvailableMediumsForRoute,
  getBookDetails,
  isValidMedium,
  lookupLiveRouteRegistryDoc,
} from '@/lib/data/firestore-reader';
import {
  buildBookJsonLd,
  buildOgImageUrl,
  getCanonicalUrl,
  getHreflangAlternates,
  sanitizeMetaDescription,
  sanitizeMetaTitle,
  SITE_NAME,
} from '@/lib/seo/structured-data';

export const revalidate = 3600;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ medium: string; classSlug: string; subjectSlug: string }>;
}): Promise<Metadata> {
  const { medium, classSlug, subjectSlug } = await params;
  if (!isValidMedium(medium)) {
    return { title: 'Not Found', robots: { index: false, follow: false } };
  }

  const data = await getBookDetails(medium, classSlug, subjectSlug);
  if (!data) {
    return { title: 'Book Not Found', robots: { index: false, follow: false } };
  }

  const { taxonomy, classItem, book } = data;
  const availableMediums = await getAvailableMediumsForRoute(
    { type: 'book', classSlug, subjectSlug },
    taxonomy,
  );
  const title = sanitizeMetaTitle(
    `${book.title} — ${classItem.name} Chapters, Notes & Solutions`,
    `${book.title} (${classItem.name})`,
    { className: classItem.name },
  );
  const description = sanitizeMetaDescription(
    book.description,
    `Access ${book.chapterCount} NCERT ${classItem.name} ${book.subjectName} chapters with revision notes, textbook solutions, and ${book.quizCount} MCQs.`,
  );
  const canonicalUrl = getCanonicalUrl(`/${medium}/${classSlug}/${subjectSlug}`);
  const fullTitle = `${title} | ${SITE_NAME}`;
  const ogImageUrl = buildOgImageUrl({
    title,
    subtitle: description,
    badge: `${classItem.name} · ${book.subjectName}`,
  });

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
      languages: getHreflangAlternates(`/${classSlug}/${subjectSlug}`, availableMediums),
    },
    openGraph: {
      title: fullTitle,
      description,
      url: canonicalUrl,
      locale: taxonomy.locale,
      type: 'website',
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

export default async function BookSyllabusPage({
  params,
}: {
  params: Promise<{ medium: string; classSlug: string; subjectSlug: string }>;
}) {
  const { medium, classSlug, subjectSlug } = await params;
  if (!isValidMedium(medium)) {
    notFound();
  }

  const data = await getBookDetails(medium, classSlug, subjectSlug);
  if (!data) {
    const regEntry = await lookupLiveRouteRegistryDoc(`/${medium}/${classSlug}/${subjectSlug}`);
    if (regEntry?.statusCode === 301 && regEntry.toPath) {
      permanentRedirect(regEntry.toPath);
    }
    notFound();
  }

  const { taxonomy, classItem, book } = data;
  const navContext = await buildAppNavContext(taxonomy);
  const isHi = medium === 'hi';

  const breadcrumbs = [
    { name: isHi ? 'होम' : 'Home', href: `/${medium}` },
    { name: classItem.name, href: `/${medium}/${classItem.slug}` },
    { name: book.title, href: `/${medium}/${classItem.slug}/${book.slug}` },
  ];

  const jsonLd = buildBookJsonLd(medium, taxonomy.locale, classItem, book, breadcrumbs);

  return (
    <AppShell medium={medium} navContext={navContext}>
      <JsonLdScript id="book-jsonld" data={jsonLd} />

      <div className="mx-auto max-w-6xl px-3 sm:px-5 pt-3 sm:pt-5 pb-6 sm:pb-10">
        <Breadcrumbs items={breadcrumbs} />

        {/* Compact Answer-First Book Syllabus Header */}
        <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex items-center gap-3 sm:gap-3.5">
            <GeneratedEmblem
              emblem={book.emblem}
              size="lg"
              label={`${book.title} emblem`}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs font-mono-num text-slate-600 dark:text-slate-400">
                <span className="font-sans font-semibold text-indigo-700 dark:text-indigo-300">
                  {classItem.name} · {book.subjectName}
                </span>
                <span aria-hidden="true">·</span>
                <span>{book.ncertCode}</span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-slate-900 dark:text-white">{book.chapterCount}</strong>{' '}
                  {isHi ? 'अध्याय' : 'Chs'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-indigo-700 dark:text-indigo-300 font-semibold">
                  {book.quizCount} {isHi ? 'MCQ' : 'MCQs'}
                </span>
              </div>
              <h1 className="mt-0.5 text-[20px] leading-[24px] tracking-[-0.025em] font-bold text-slate-900 dark:text-white">
                {book.title}
              </h1>
            </div>
          </div>
        </section>

        {/* Sequential Chapters Syllabus List */}
        <section aria-labelledby="chapters-list-heading" className="mt-4 sm:mt-6">
          <div className="flex items-baseline justify-between gap-2">
            <h2
              id="chapters-list-heading"
              className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white"
            >
              {isHi ? 'क्रमबद्ध अध्याय सूची' : 'Chapters'}
            </h2>
            <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
              {book.chapters.length} {isHi ? 'अध्याय' : book.chapters.length === 1 ? 'Chapter' : 'Chapters'}
            </span>
          </div>
          <p className="sr-only">
            {isHi
              ? 'सीधे सारांश, नोट्स, हल, महत्वपूर्ण प्रश्न या MCQ क्विज़ खोलें'
              : 'Jump directly into Overview, Notes, Solutions, Important Qs, or MCQ Quizzes'}
          </p>

          <div className="mt-2.5 sm:mt-3.5 space-y-2 sm:space-y-2.5">
            {book.chapters.map((chapter) => (
              <ChapterRow key={chapter.chapterKey} chapter={chapter} />
            ))}
          </div>
        </section>

        {/* Crawler-accessible & reader-expandable book overview */}
        {book.description && (
          <details className="mt-4 sm:mt-6 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 dark:border-slate-800/80 dark:bg-slate-900/40">
            <summary className="cursor-pointer text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 select-none">
              {isHi ? `${book.title} के बारे में` : `About ${book.title}`}
            </summary>
            <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300 max-w-3xl">
              {book.description}
            </p>
          </details>
        )}
      </div>
    </AppShell>
  );
}
