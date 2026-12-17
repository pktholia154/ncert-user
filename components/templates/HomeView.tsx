import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { AppShell } from '@/components/organisms/AppShell';
import { ClientIslandBoundary } from '@/components/atoms/ClientIslandBoundary';
import { JsonLdScript } from '@/components/atoms/JsonLdScript';
import { ClassCard } from '@/components/molecules/ClassCard';
import { ContinueReadingCard } from '@/components/molecules/ContinueReadingCard';
import { HomeSearchToolbar } from '@/components/molecules/HomeSearchToolbar';
import {
  DEFAULT_LANG,
  LANGUAGE_META,
  buildHomeUrl,
  getLanguageMeta,
  type MediumId,
  type PageLanguageContext,
} from '@/lib/i18n/languages';
import {
  buildAppNavContext,
  buildSearchIndex,
  getRouteAlternatePaths,
  getTaxonomyByMedium,
} from '@/lib/data/firestore-reader';
import {
  buildHomeJsonLd,
  buildHreflangAlternatesFromMap,
  buildOgImageUrl,
  formatOgLocale,
  getCanonicalUrl,
  sanitizeMetaDescription,
  sanitizeMetaTitle,
  SITE_NAME,
} from '@/lib/seo/structured-data';

const NOT_FOUND_METADATA: Metadata = {
  title: 'Page Not Found',
  robots: { index: false, follow: false },
};

const META_TITLE_MAX_LENGTH = 54;

function buildOgAlternateLocales(
  alternatePaths: Partial<Record<MediumId, string>>,
  currentMedium: MediumId,
): string[] {
  const result: string[] = [];
  for (const code of Object.keys(alternatePaths) as MediumId[]) {
    if (code === currentMedium) continue;
    if (!alternatePaths[code]) continue;
    const meta = LANGUAGE_META[code];
    if (meta) {
      result.push(formatOgLocale(meta.locale));
    }
  }
  return result;
}

export async function generateHomeMetadata(medium: MediumId): Promise<Metadata> {
  const [taxonomy, alternatePaths] = await Promise.all([
    getTaxonomyByMedium(medium),
    getRouteAlternatePaths({ type: 'home' }),
  ]);

  const isUnpublishedMedium = medium !== DEFAULT_LANG && !taxonomy.hasOwnMediumContent;
  const isEmpty = taxonomy.classes.length === 0 || isUnpublishedMedium;
  if (isUnpublishedMedium) {
    return NOT_FOUND_METADATA;
  }

  const isHi = medium === 'hi';
  const rawTitle = isHi
    ? `NCERT नोट्स, हल और MCQ क्विज़ (${taxonomy.nativeLabel})`
    : `NCERT Notes, Textbook Solutions & MCQ Quizzes (${taxonomy.label})`;
  const title = sanitizeMetaTitle(rawTitle, `NCERT Curriculum Hub (${taxonomy.label})`, {
    maxLength: META_TITLE_MAX_LENGTH,
  });

  const rawDescription = isHi
    ? `${taxonomy.stats.classes} कक्षाएँ, ${taxonomy.stats.books} पुस्तकें और ${taxonomy.stats.chapters} प्रकाशित अध्याय—NCERT हिन्दी माध्यम अध्ययन हब।`
    : `Study ${taxonomy.stats.classes} NCERT ${taxonomy.stats.classes === 1 ? 'class' : 'classes'}, ${taxonomy.stats.books} ${taxonomy.stats.books === 1 ? 'textbook' : 'textbooks'}, and ${taxonomy.stats.chapters} published ${taxonomy.stats.chapters === 1 ? 'chapter' : 'chapters'} with revision notes, textbook solutions, and MCQ quizzes in ${taxonomy.label}.`;
  const description = sanitizeMetaDescription(rawDescription, rawDescription);

  const canonicalUrl = getCanonicalUrl(buildHomeUrl(medium));
  const fullTitle = `${title} | ${SITE_NAME}`;
  const ogImageUrl = buildOgImageUrl({
    title,
    subtitle: description,
    badge: `NCERT+ · ${taxonomy.label}`,
  });
  const languages = isEmpty ? {} : buildHreflangAlternatesFromMap(alternatePaths);
  const alternateLocale = isEmpty ? [] : buildOgAlternateLocales(alternatePaths, medium);

  return {
    title,
    description,
    robots: isEmpty ? { index: false, follow: true } : { index: true, follow: true },
    alternates: {
      canonical: canonicalUrl,
      ...(Object.keys(languages).length > 0 ? { languages } : {}),
    },
    openGraph: {
      title: fullTitle,
      description,
      url: canonicalUrl,
      locale: formatOgLocale(taxonomy.locale),
      ...(alternateLocale.length > 0 ? { alternateLocale } : {}),
      type: 'website',
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: fullTitle }],
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      images: [ogImageUrl],
    },
  };
}

export async function renderHomeView(medium: MediumId) {
  const taxonomy = await getTaxonomyByMedium(medium);
  if (medium !== DEFAULT_LANG && !taxonomy.hasOwnMediumContent) {
    notFound();
  }

  const navContext = await buildAppNavContext(taxonomy);
  const searchIndex = buildSearchIndex(taxonomy);
  const isHi = medium === 'hi';

  const homeHref = buildHomeUrl(medium);
  const breadcrumbs = [{ name: isHi ? 'होम' : 'Home', href: homeHref }];
  const jsonLd = buildHomeJsonLd(taxonomy, breadcrumbs, navContext.availableMediums);

  const pageContext: PageLanguageContext = {
    kind: 'home',
    routeMedium: medium,
    contentMedium: medium,
  };

  return (
    <>
      <JsonLdScript id="home-jsonld" data={jsonLd} />
      <AppShell medium={medium} navContext={navContext} pageContext={pageContext}>
        <div
          lang={taxonomy.locale}
          dir={getLanguageMeta(medium).dir}
          className="mx-auto max-w-6xl px-3 sm:px-5 pt-3.5 sm:pt-6 pb-6 sm:pb-10"
        >
          <section aria-label="Search NCERT curriculum">
            <ClientIslandBoundary>
              <HomeSearchToolbar medium={medium} searchIndex={searchIndex} />
            </ClientIslandBoundary>
          </section>

          <section
            aria-label="Curriculum overview and study dashboard"
            className="mt-3.5 sm:mt-5 grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-12 items-stretch"
          >
            <div className="lg:col-span-5 grid grid-cols-3 lg:grid-cols-2 gap-1.5 sm:gap-2.5">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 sm:p-3.5 dark:border-slate-800 dark:bg-slate-900/60 flex flex-col justify-between">
                <span className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                  {isHi ? 'कक्षाएँ' : 'Classes'}
                </span>
                <p className="mt-1 font-mono-num text-lg sm:text-2xl font-bold text-slate-900 dark:text-white leading-none">
                  {taxonomy.stats.classes}
                </p>
                <span className="hidden sm:block mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {taxonomy.classes.length > 0
                    ? taxonomy.classes.map((c) => c.name).join(', ')
                    : isHi
                      ? 'शीघ्र उपलब्ध'
                      : 'Awaiting publish'}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 sm:p-3.5 dark:border-slate-800 dark:bg-slate-900/60 flex flex-col justify-between">
                <span className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                  {isHi ? 'पुस्तकें' : 'Books'}
                </span>
                <p className="mt-1 font-mono-num text-lg sm:text-2xl font-bold text-slate-900 dark:text-white leading-none">
                  {taxonomy.stats.books}
                </p>
                <span className="hidden sm:block mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {isHi ? 'आधिकारिक NCERT' : 'Official NCERT titles'}
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 sm:p-3.5 dark:border-slate-800 dark:bg-slate-900/60 flex flex-col justify-between lg:col-span-2">
                <span className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                  {isHi ? 'अध्याय' : 'Chapters'}
                </span>
                <p className="mt-1 font-mono-num text-lg sm:text-2xl font-bold text-indigo-700 dark:text-indigo-300 leading-none">
                  {taxonomy.stats.chapters}
                </p>
                <span className="hidden sm:block mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {isHi ? 'नोट्स · हल · महत्वपूर्ण प्रश्न · MCQ' : 'Notes · Solutions · Important Qs · MCQs'}
                </span>
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col">
              <div className="flex-1 grid">
                <ClientIslandBoundary>
                  <ContinueReadingCard medium={medium} />
                </ClientIslandBoundary>
              </div>
            </div>
          </section>

          <section aria-labelledby="classes-grid-heading" className="mt-5 sm:mt-8">
            <div className="flex items-baseline justify-between gap-2">
              <h2
                id="classes-grid-heading"
                className="fluid-h2 font-bold text-slate-900 dark:text-white"
              >
                {isHi ? 'अपनी कक्षा चुनें' : 'Browse by Class'}
              </h2>
              <span className="text-[11px] sm:text-xs font-mono-num text-slate-500 dark:text-slate-400 shrink-0">
                {taxonomy.nativeLabel} · {taxonomy.classes.length}{' '}
                {isHi ? 'कक्षाएँ' : taxonomy.classes.length === 1 ? 'Class' : 'Classes'}
              </span>
            </div>

            {taxonomy.classes.length > 0 ? (
              <div className="mt-2.5 sm:mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 sm:gap-3">
                {taxonomy.classes.map((cls) => (
                  <ClassCard key={cls.id} medium={medium} classItem={cls} />
                ))}
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-6 text-center dark:border-slate-800 dark:bg-slate-900/60">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {isHi
                    ? 'हिन्दी माध्यम में अभी कोई अध्याय प्रकाशित नहीं है'
                    : 'No published chapters found in this medium yet'}
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  {isHi
                    ? 'नए हिन्दी माध्यम NCERT अध्याय प्रकाशित होते ही यहाँ स्वतः दिखाई देंगे।'
                    : 'New chapters will appear here automatically as soon as they are published.'}
                </p>
                {medium !== DEFAULT_LANG && (
                  <Link
                    href="/"
                    className="mt-4 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950"
                  >
                    <span>Explore English Medium</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}
              </div>
            )}
          </section>

          <section
            aria-labelledby="hub-heading"
            className="mt-6 sm:mt-9 pt-5 sm:pt-6 border-t border-slate-200/80 dark:border-slate-800/80"
          >
            <p className="text-[11px] sm:text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              {isHi ? 'NCERT+ पाठ्यक्रम पुस्तकालय · CBSE' : 'NCERT+ Library · Live CBSE Syllabus'}
            </p>
            <h1
              id="hub-heading"
              className="mt-1 text-[22px] leading-[25px] tracking-[-0.025em] font-bold text-[#23262d] dark:text-white max-w-3xl"
            >
              {isHi
                ? 'NCERT के लिए सुव्यवस्थित नोट्स, हल और MCQ अभ्यास'
                : 'NCERT/CBSE Solutions, Notes, Books, Question Bank, Quiz, Previous Papers PYQ and Exemplars at one place'}
            </h1>

            <details className="mt-3.5 sm:mt-4 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 dark:border-slate-800/80 dark:bg-slate-900/40">
              <summary className="cursor-pointer text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 select-none">
                {isHi ? 'NCERT+ पाठ्यक्रम पुस्तकालय के बारे में' : 'About NCERT+ Curriculum Library'}
              </summary>
              <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 max-w-3xl">
                {isHi
                  ? 'प्रत्येक प्रकाशित अध्याय के लिए त्वरित सारांश, KaTeX सूत्र, वैज्ञानिक आरेख, चरणबद्ध NCERT अभ्यास हल और परीक्षा-आधारित MCQ क्विज़।'
                  : 'Every published chapter organized into concise overviews, structured revision notes, visual charts and diagrams, complete NCERT solutions, CBSE important questions, and tiered MCQ quizzes.'}
              </p>
            </details>
          </section>
        </div>
      </AppShell>
    </>
  );
}
