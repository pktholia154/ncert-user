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

      <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-7 sm:pt-9 pb-12">
        <Breadcrumbs items={breadcrumbs} />

        {/* Answer-First Book Syllabus Header */}
        <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-6 sm:p-7 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4 min-w-0">
              <GeneratedEmblem
                emblem={book.emblem}
                size="lg"
                label={`${book.title} emblem`}
              />
              <div className="min-w-0">
                <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300 font-mono-num">
                  {classItem.name} · {book.subjectName} · {book.ncertCode}
                </p>
                <h1 className="mt-1 text-[24px] leading-[28px] tracking-[-0.025em] font-bold text-slate-900 dark:text-white">
                  {book.title}
                </h1>
                <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-700 dark:text-slate-300 max-w-3xl">
                  {book.description}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-5 shrink-0 font-mono-num text-xs text-slate-600 dark:text-slate-300 pt-1">
              <div>
                <p className="text-xl font-bold text-slate-900 dark:text-white">
                  {book.chapterCount}
                </p>
                <p>{isHi ? 'अध्याय' : 'Chapters'}</p>
              </div>
              <div className="h-8 w-px bg-slate-200 dark:bg-slate-800" aria-hidden="true" />
              <div>
                <p className="text-xl font-bold text-indigo-700 dark:text-indigo-300">
                  {book.quizCount}
                </p>
                <p>{isHi ? 'अभ्यास प्रश्न' : 'MCQs'}</p>
              </div>
            </div>
          </div>
        </section>

        {/* Sequential Chapters Syllabus List */}
        <section aria-labelledby="chapters-list-heading" className="mt-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2
              id="chapters-list-heading"
              className="font-display text-xl font-semibold text-slate-900 dark:text-white"
            >
              {isHi ? 'क्रमबद्ध अध्याय सूची' : 'Sequential Chapter Syllabus'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isHi
                ? 'सीधे सारांश, नोट्स, हल, महत्वपूर्ण प्रश्न या MCQ क्विज़ खोलें'
                : 'Jump directly into Overview, Notes, Solutions, Important Qs, or MCQ Quizzes'}
            </p>
          </div>

          <div className="mt-5 space-y-4">
            {book.chapters.map((chapter) => (
              <ChapterRow key={chapter.chapterKey} chapter={chapter} />
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
