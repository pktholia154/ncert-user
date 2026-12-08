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

      <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-7 sm:pt-9 pb-12">
        <Breadcrumbs items={breadcrumbs} />

        {/* Answer-First Class SEO Header */}
        <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-6 sm:p-7 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-4 min-w-0">
              <GeneratedEmblem
                emblem={classItem.emblem}
                size="lg"
                label={`${classItem.name} emblem`}
              />
              <div className="min-w-0">
                <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">
                  {taxonomy.nativeLabel} · {classItem.tagline}
                </p>
                <h1 className="mt-1 text-[24px] leading-[28px] tracking-[-0.025em] font-bold text-slate-900 dark:text-white">
                  {isHi
                    ? `NCERT ${classItem.name} पाठ्यक्रम एवं पाठ्यपुस्तकें`
                    : `NCERT ${classItem.name} Complete Syllabus & Textbooks`}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-5 shrink-0 font-mono-num text-xs text-slate-600 dark:text-slate-300 pt-1">
              <div>
                <p className="text-xl font-bold text-slate-900 dark:text-white">
                  {classItem.bookCount}
                </p>
                <p>{isHi ? 'पुस्तकें' : 'Books'}</p>
              </div>
              <div className="h-8 w-px bg-slate-200 dark:bg-slate-800" aria-hidden="true" />
              <div>
                <p className="text-xl font-bold text-slate-900 dark:text-white">
                  {classItem.chapterCount}
                </p>
                <p>{isHi ? 'अध्याय' : 'Chapters'}</p>
              </div>
              <div className="h-8 w-px bg-slate-200 dark:bg-slate-800" aria-hidden="true" />
              <div>
                <p className="text-xl font-bold text-indigo-700 dark:text-indigo-300">
                  {classItem.quizCount}
                </p>
                <p>{isHi ? 'क्विज़' : 'MCQs'}</p>
              </div>
            </div>
          </div>

          <p className="mt-4 text-sm sm:text-base leading-relaxed text-slate-700 dark:text-slate-300 max-w-4xl">
            {classItem.overview}
          </p>
        </section>

        {/* Subject Filter Buttons + Clean Book List */}
        <ClassBookFilterList
          medium={medium}
          classSlug={classItem.slug}
          subjects={classItem.subjects}
          books={classItem.books}
        />
      </div>
    </AppShell>
  );
}
