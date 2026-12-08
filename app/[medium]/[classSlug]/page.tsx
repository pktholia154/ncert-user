import React from 'react';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { AppShell } from '@/components/organisms/AppShell';
import { ClassBookFilterList } from '@/components/organisms/ClassBookFilterList';
import { GeneratedEmblem } from '@/components/atoms/GeneratedEmblem';
import { JsonLdScript } from '@/components/atoms/JsonLdScript';
import { Breadcrumbs } from '@/components/molecules/Breadcrumbs';
import {
  buildAppNavContext,
  getAvailableMediumsForRoute,
  getClassDetails,
  isValidMedium,
  lookupLiveRouteRegistryDoc,
} from '@/lib/data/firestore-reader';
import {
  buildClassJsonLd,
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
  params: Promise<{ medium: string; classSlug: string }>;
}): Promise<Metadata> {
  const { medium, classSlug } = await params;
  if (!isValidMedium(medium)) {
    return { title: 'Not Found', robots: { index: false, follow: false } };
  }

  const data = await getClassDetails(medium, classSlug);
  if (!data) {
    return { title: 'Class Not Found', robots: { index: false, follow: false } };
  }

  const { taxonomy, classItem } = data;
  const availableMediums = await getAvailableMediumsForRoute(
    { type: 'class', classSlug },
    taxonomy,
  );
  const fallbackTitle = `NCERT ${classItem.name} Books, Notes & Solutions`;
  const title = sanitizeMetaTitle(
    `NCERT ${classItem.name} Books, Notes & Solutions (${taxonomy.label})`,
    fallbackTitle,
    { className: classItem.name },
  );
  const description = sanitizeMetaDescription(
    classItem.overview,
    `Explore NCERT ${classItem.name} textbooks, chapter notes, textbook solutions, and MCQ practice quizzes.`,
  );
  const canonicalUrl = getCanonicalUrl(`/${medium}/${classSlug}`);
  const fullTitle = `${title} | ${SITE_NAME}`;
  const ogImageUrl = buildOgImageUrl({
    title,
    subtitle: description,
    badge: `${classItem.name} · ${taxonomy.label}`,
  });

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
      languages: getHreflangAlternates(`/${classSlug}`, availableMediums),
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

export default async function ClassDetailsPage({
  params,
}: {
  params: Promise<{ medium: string; classSlug: string }>;
}) {
  const { medium, classSlug } = await params;
  if (!isValidMedium(medium)) {
    notFound();
  }

  const data = await getClassDetails(medium, classSlug);
  if (!data) {
    const regEntry = await lookupLiveRouteRegistryDoc(`/${medium}/${classSlug}`);
    if (regEntry?.statusCode === 301 && regEntry.toPath) {
      permanentRedirect(regEntry.toPath);
    }
    notFound();
  }

  const { taxonomy, classItem } = data;
  const navContext = await buildAppNavContext(taxonomy);
  const isHi = medium === 'hi';

  const breadcrumbs = [
    { name: isHi ? 'होम' : 'Home', href: `/${medium}` },
    { name: classItem.name, href: `/${medium}/${classItem.slug}` },
  ];

  const jsonLd = buildClassJsonLd(medium, taxonomy.locale, classItem, breadcrumbs);

  return (
    <AppShell medium={medium} navContext={navContext}>
      <JsonLdScript id="class-jsonld" data={jsonLd} />

      <div className="mx-auto max-w-6xl px-3 sm:px-5 pt-3 sm:pt-5 pb-6 sm:pb-10">
        <Breadcrumbs items={breadcrumbs} />

        {/* Compact Answer-First Class Header */}
        <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex items-center gap-3 sm:gap-3.5">
            <GeneratedEmblem
              emblem={classItem.emblem}
              size="lg"
              label={`${classItem.name} emblem`}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs font-mono-num text-slate-600 dark:text-slate-400">
                <span className="font-sans font-semibold text-indigo-700 dark:text-indigo-300">
                  {taxonomy.nativeLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-slate-900 dark:text-white">{classItem.bookCount}</strong>{' '}
                  {isHi ? 'पुस्तकें' : 'Books'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="text-slate-900 dark:text-white">{classItem.chapterCount}</strong>{' '}
                  {isHi ? 'अध्याय' : 'Chs'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="text-indigo-700 dark:text-indigo-300 font-semibold">
                  {classItem.quizCount} {isHi ? 'क्विज़' : 'MCQs'}
                </span>
              </div>
              <h1 className="mt-0.5 text-[20px] leading-[24px] tracking-[-0.025em] font-bold text-slate-900 dark:text-white">
                {isHi
                  ? `NCERT ${classItem.name} पाठ्यक्रम एवं पाठ्यपुस्तकें`
                  : `NCERT ${classItem.name} Complete Syllabus & Textbooks`}
              </h1>
              <p className="sr-only">{classItem.tagline}</p>
            </div>
          </div>
        </section>

        {/* Subject Filter Buttons + Dense Book List */}
        <ClassBookFilterList
          medium={medium}
          classSlug={classItem.slug}
          subjects={classItem.subjects}
          books={classItem.books}
        />

        {/* Crawler-accessible & reader-expandable syllabus overview */}
        {classItem.overview && (
          <details className="mt-4 sm:mt-6 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 dark:border-slate-800/80 dark:bg-slate-900/40">
            <summary className="cursor-pointer text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 select-none">
              {isHi ? `NCERT ${classItem.name} पाठ्यक्रम विवरण` : `About NCERT ${classItem.name} Syllabus`}
            </summary>
            <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-slate-300 max-w-4xl">
              {classItem.overview}
            </p>
          </details>
        )}
      </div>
    </AppShell>
  );
}
