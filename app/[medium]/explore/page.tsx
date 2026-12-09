import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AppShell } from '@/components/organisms/AppShell';
import { ExploreChaptersView } from '@/components/organisms/ExploreChaptersView';
import { Breadcrumbs } from '@/components/molecules/Breadcrumbs';
import { JsonLdScript } from '@/components/atoms/JsonLdScript';
import {
  buildAppNavContext,
  flattenTaxonomyChapters,
  getAvailableMediumsForRoute,
  getTaxonomyByMedium,
  isValidMedium,
} from '@/lib/data/firestore-reader';
import {
  buildExploreJsonLd,
  buildOgImageUrl,
  getCanonicalUrl,
  getHreflangAlternates,
  sanitizeMetaDescription,
  sanitizeMetaTitle,
  SITE_NAME,
} from '@/lib/seo/structured-data';

export const revalidate = 900;

export async function generateStaticParams() {
  return [{ medium: 'en' }, { medium: 'hi' }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ medium: string }>;
}): Promise<Metadata> {
  const { medium } = await params;
  if (!isValidMedium(medium)) {
    return { title: 'Not Found', robots: { index: false, follow: false } };
  }

  const taxonomy = await getTaxonomyByMedium(medium);
  const isEmpty = taxonomy.classes.length === 0;
  const availableMediums = isEmpty
    ? []
    : await getAvailableMediumsForRoute({ type: 'home' }, taxonomy);

  const rawTitle =
    medium === 'hi'
      ? `सभी NCERT अध्याय खोजें (${taxonomy.nativeLabel})`
      : `Explore All NCERT Chapters (${taxonomy.label})`;
  const title = sanitizeMetaTitle(rawTitle, `Explore NCERT Chapters (${taxonomy.label})`);

  const rawDescription =
    medium === 'hi'
      ? `${taxonomy.stats.chapters} प्रकाशित NCERT अध्यायों को शीर्षक से खोजें — नोट्स, हल और MCQ अभ्यास सहित।`
      : `Browse and search all ${taxonomy.stats.chapters} published NCERT chapters across ${taxonomy.stats.classes} classes by chapter title with instant access to notes, solutions, and quizzes.`;
  const description = sanitizeMetaDescription(rawDescription, rawDescription);

  const canonicalUrl = getCanonicalUrl(`/${medium}/explore`);
  const fullTitle = `${title} | ${SITE_NAME}`;
  const ogImageUrl = buildOgImageUrl({
    title,
    subtitle: description,
    badge: `Explore · ${taxonomy.label}`,
  });

  return {
    title,
    description,
    robots: isEmpty ? { index: false, follow: true } : { index: true, follow: true },
    alternates: {
      canonical: canonicalUrl,
      ...(availableMediums.length > 0
        ? { languages: getHreflangAlternates('/explore', availableMediums) }
        : {}),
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

export default async function ExplorePage({
  params,
}: {
  params: Promise<{ medium: string }>;
}) {
  const { medium } = await params;
  if (!isValidMedium(medium)) {
    notFound();
  }

  const taxonomy = await getTaxonomyByMedium(medium);
  const navContext = await buildAppNavContext(taxonomy);
  const allChapters = flattenTaxonomyChapters(taxonomy);
  const isHi = medium === 'hi';

  const breadcrumbs = [
    { name: isHi ? 'होम' : 'Home', href: `/${medium}` },
    { name: isHi ? 'एक्सप्लोर' : 'Explore', href: `/${medium}/explore` },
  ];

  const jsonLd = buildExploreJsonLd(taxonomy, allChapters, breadcrumbs);

  return (
    <AppShell medium={medium} navContext={navContext}>
      <JsonLdScript id="explore-jsonld" data={jsonLd} />

      <div className="mx-auto max-w-6xl px-3 sm:px-5 pt-3 sm:pt-5 pb-6 sm:pb-10">
        <Breadcrumbs items={breadcrumbs} />

        <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="fluid-h1 font-bold text-slate-900 dark:text-white">
              {isHi ? 'सभी अध्याय एक्सप्लोर करें' : 'Explore All Chapters'}
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {isHi
                ? 'शीर्षक से अध्याय खोजें, बुकमार्क करें और सीधे नोट्स या क्विज़ खोलें।'
                : 'Search directly in chapter titles, bookmark priorities, and jump straight into study modules.'}
            </p>
          </div>
          <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400 shrink-0">
            {allChapters.length}{' '}
            {isHi ? 'अध्याय' : allChapters.length === 1 ? 'Chapter' : 'Chapters'}
          </span>
        </header>

        <ExploreChaptersView medium={medium} chapters={allChapters} />
      </div>
    </AppShell>
  );
}
