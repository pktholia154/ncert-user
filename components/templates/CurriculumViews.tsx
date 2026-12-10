import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { ArrowLeft, ArrowRight, Clock, FileDown } from 'lucide-react';
import { AppShell } from '@/components/organisms/AppShell';
import { ClassBookFilterList } from '@/components/organisms/ClassBookFilterList';
import {
  ContentBlockRenderer,
  extractTocItems,
} from '@/components/organisms/ContentBlockRenderer';
import { ExploreChaptersView } from '@/components/organisms/ExploreChaptersView';
import {
  CollapsibleToc,
  ModuleStickyTabs,
} from '@/components/organisms/ModuleReaderControls';
import { QuizRunner } from '@/components/organisms/QuizRunner';
import {
  extractQuizTocItems,
  QuizSeoQuestionBank,
} from '@/components/organisms/QuizSeoQuestionBank';
import { SavedChaptersManager } from '@/components/organisms/SavedChaptersManager';
import { StudentProfileDashboard } from '@/components/organisms/StudentProfileDashboard';
import { ClientIslandBoundary } from '@/components/atoms/ClientIslandBoundary';
import { GeneratedEmblem } from '@/components/atoms/GeneratedEmblem';
import { JsonLdScript } from '@/components/atoms/JsonLdScript';
import { Breadcrumbs } from '@/components/molecules/Breadcrumbs';
import { ChapterRow } from '@/components/molecules/ChapterRow';
import { ClassCard } from '@/components/molecules/ClassCard';
import { ContinueReadingCard } from '@/components/molecules/ContinueReadingCard';
import { HomeSearchToolbar } from '@/components/molecules/HomeSearchToolbar';
import { ReviewerBadge } from '@/components/molecules/ReviewerBadge';
import {
  DEFAULT_LANG,
  LANGUAGE_META,
  NIL_MEDIUM,
  buildBookUrl,
  buildChapterUrl,
  buildClassUrl,
  buildExploreUrl,
  buildHomeUrl,
  buildProfileUrl,
  buildSavedUrl,
  getLanguageMeta,
  resolvePublishedModules,
  type CanonicalModuleSlug,
  type MediumId,
  type PageLanguageContext,
} from '@/lib/i18n/languages';
import {
  buildAppNavContext,
  buildSearchIndex,
  flattenTaxonomyChapters,
  getBookDetails,
  getCatalogManifest,
  getChapterFull,
  getClassDetails,
  getRouteAlternatePaths,
  getTaxonomyByMedium,
  lookupLiveRouteRegistryDoc,
  normalizeModuleSlug,
} from '@/lib/data/firestore-reader';
import {
  buildBookJsonLd,
  buildClassJsonLd,
  buildExploreJsonLd,
  buildHomeJsonLd,
  buildHreflangAlternatesFromMap,
  buildModuleJsonLd,
  buildOgImageUrl,
  formatModuleLabel,
  formatOgLocale,
  getCanonicalUrl,
  normalizeSchemaDate,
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

function pickChapterTargetModule(
  preferred: CanonicalModuleSlug,
  availableModules?: readonly string[],
): CanonicalModuleSlug {
  const published = resolvePublishedModules(availableModules);
  return published.includes(preferred) ? preferred : published[0];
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
  const featuredChapter = taxonomy.classes[0]?.books[0]?.chapters[0] ?? null;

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
                <ContinueReadingCard medium={medium} featuredChapter={featuredChapter} />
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

export async function generateExploreMetadata(medium: MediumId): Promise<Metadata> {
  const [taxonomy, alternatePaths] = await Promise.all([
    getTaxonomyByMedium(medium),
    getRouteAlternatePaths({ type: 'explore' }),
  ]);

  if (medium !== DEFAULT_LANG && !taxonomy.hasOwnMediumContent) {
    return NOT_FOUND_METADATA;
  }

  const isEmpty = taxonomy.classes.length === 0;
  const isHi = medium === 'hi';
  const rawTitle = isHi
    ? `सभी NCERT अध्याय खोजें (${taxonomy.nativeLabel})`
    : `Explore All NCERT Chapters (${taxonomy.label})`;
  const title = sanitizeMetaTitle(rawTitle, `Explore NCERT Chapters (${taxonomy.label})`, {
    maxLength: META_TITLE_MAX_LENGTH,
  });

  const rawDescription = isHi
    ? `${taxonomy.stats.chapters} प्रकाशित NCERT अध्यायों को शीर्षक से खोजें — नोट्स, हल और MCQ अभ्यास सहित।`
    : `Browse and search all ${taxonomy.stats.chapters} published NCERT chapters across ${taxonomy.stats.classes} classes by chapter title with instant access to notes, solutions, and quizzes.`;
  const description = sanitizeMetaDescription(rawDescription, rawDescription);

  const canonicalUrl = getCanonicalUrl(buildExploreUrl(medium));
  const fullTitle = `${title} | ${SITE_NAME}`;
  const ogImageUrl = buildOgImageUrl({
    title,
    subtitle: description,
    badge: `Explore · ${taxonomy.label}`,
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

export async function renderExploreView(medium: MediumId) {
  const taxonomy = await getTaxonomyByMedium(medium);
  if (medium !== DEFAULT_LANG && !taxonomy.hasOwnMediumContent) {
    notFound();
  }

  const navContext = await buildAppNavContext(taxonomy);
  const allChapters = flattenTaxonomyChapters(taxonomy);
  const isHi = medium === 'hi';

  const breadcrumbs = [
    { name: isHi ? 'होम' : 'Home', href: buildHomeUrl(medium) },
    { name: isHi ? 'एक्सप्लोर' : 'Explore', href: buildExploreUrl(medium) },
  ];

  const jsonLd = buildExploreJsonLd(taxonomy, allChapters, breadcrumbs, navContext.availableMediums);

  const pageContext: PageLanguageContext = {
    kind: 'explore',
    routeMedium: medium,
    contentMedium: medium,
  };

  return (
    <>
      <JsonLdScript id="explore-jsonld" data={jsonLd} />
      <AppShell medium={medium} navContext={navContext} pageContext={pageContext}>
        <div
          lang={taxonomy.locale}
          dir={getLanguageMeta(medium).dir}
          className="mx-auto max-w-6xl px-3 sm:px-5 pt-3 sm:pt-5 pb-6 sm:pb-10"
        >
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
    </>
  );
}

export const SAVED_METADATA: Metadata = {
  title: 'Saved Chapters & Study Priorities',
  description:
    'Organize your bookmarked NCERT chapters systematically under parent subjects with study priorities and reading status.',
  robots: { index: false, follow: false },
};

export async function renderSavedView(medium: MediumId) {
  const taxonomy = await getTaxonomyByMedium(medium);
  const navContext = await buildAppNavContext(taxonomy);
  const catalogChapters = flattenTaxonomyChapters(taxonomy);
  const isHi = medium === 'hi';

  const breadcrumbs = [
    { name: isHi ? 'होम' : 'Home', href: buildHomeUrl(medium) },
    { name: isHi ? 'सहेजे गए' : 'Saved', href: buildSavedUrl(medium) },
  ];

  const pageContext: PageLanguageContext = {
    kind: 'saved',
    routeMedium: medium,
    contentMedium: medium,
  };

  return (
    <AppShell medium={medium} navContext={navContext} pageContext={pageContext}>
      <div className="mx-auto max-w-5xl px-3 sm:px-5 pt-2.5 sm:pt-4 pb-6 sm:pb-10">
        <Breadcrumbs items={breadcrumbs} />
        <header className="mb-3">
          <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isHi ? 'सहेजे गए अध्याय' : 'Saved Chapters'}
          </h1>
        </header>
        <SavedChaptersManager medium={medium} catalogChapters={catalogChapters} />
      </div>
    </AppShell>
  );
}

export const PROFILE_METADATA: Metadata = {
  title: 'Student Profile & Study Dashboard',
  description:
    'Personal student profile, study streaks, daily goals, subject-wise syllabus progress, and MCQ quiz analytics.',
  robots: { index: false, follow: false },
};

export async function renderProfileView(medium: MediumId) {
  const taxonomy = await getTaxonomyByMedium(medium);
  const navContext = await buildAppNavContext(taxonomy);
  const catalogChapters = flattenTaxonomyChapters(taxonomy);
  const classOptions = taxonomy.classes.map((cls) => ({
    slug: cls.slug,
    name: cls.name,
  }));
  const isHi = medium === 'hi';

  const breadcrumbs = [
    { name: isHi ? 'होम' : 'Home', href: buildHomeUrl(medium) },
    { name: isHi ? 'प्रोफ़ाइल' : 'Profile', href: buildProfileUrl(medium) },
  ];

  const pageContext: PageLanguageContext = {
    kind: 'profile',
    routeMedium: medium,
    contentMedium: medium,
  };

  return (
    <AppShell medium={medium} navContext={navContext} pageContext={pageContext}>
      <div className="mx-auto max-w-6xl px-3 sm:px-5 pt-3 sm:pt-5 pb-6 sm:pb-10">
        <Breadcrumbs items={breadcrumbs} />
        <header className="mb-4">
          <h1 className="fluid-h1 font-bold text-slate-900 dark:text-white">
            {isHi ? 'छात्र प्रोफ़ाइल और अध्ययन डैशबोर्ड' : 'Student Profile & Dashboard'}
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {isHi
              ? 'अपनी स्ट्रीक, दैनिक लक्ष्य, विषय-वार प्रगति और MCQ क्विज़ प्रदर्शन को एक जगह ट्रैक करें।'
              : 'Track your study streaks, daily learning targets, subject mastery, and quiz analytics.'}
          </p>
        </header>
        <StudentProfileDashboard
          medium={medium}
          catalogChapters={catalogChapters}
          classOptions={classOptions}
        />
      </div>
    </AppShell>
  );
}

export async function generateClassMetadata(
  medium: MediumId,
  classSlug: string,
): Promise<Metadata> {
  const [data, manifest, alternatePaths] = await Promise.all([
    getClassDetails(medium, classSlug),
    getCatalogManifest(),
    getRouteAlternatePaths({ type: 'class', classSlug }),
  ]);

  if (!data || (medium !== DEFAULT_LANG && !manifest.availableMediums.includes(medium))) {
    return NOT_FOUND_METADATA;
  }

  const { taxonomy, classItem } = data;
  const fallbackTitle = `NCERT ${classItem.name} Books, Notes & Solutions`;
  const title = sanitizeMetaTitle(
    `NCERT ${classItem.name} Books, Notes & Solutions (${taxonomy.label})`,
    fallbackTitle,
    { className: classItem.name, maxLength: META_TITLE_MAX_LENGTH },
  );
  const description = sanitizeMetaDescription(
    classItem.overview,
    `Explore NCERT ${classItem.name} textbooks, chapter notes, textbook solutions, and MCQ practice quizzes.`,
  );
  const canonicalUrl = getCanonicalUrl(buildClassUrl(classItem.slug, medium));
  const fullTitle = `${title} | ${SITE_NAME}`;
  const ogImageUrl = buildOgImageUrl({
    title,
    subtitle: description,
    badge: `${classItem.name} · ${taxonomy.label}`,
  });
  const languages = buildHreflangAlternatesFromMap(alternatePaths);
  const alternateLocale = buildOgAlternateLocales(alternatePaths, medium);

  return {
    title,
    description,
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

export async function renderClassView(medium: MediumId, classSlug: string) {
  const [data, manifest] = await Promise.all([
    getClassDetails(medium, classSlug),
    getCatalogManifest(),
  ]);

  if (!data || (medium !== DEFAULT_LANG && !manifest.availableMediums.includes(medium))) {
    const regEntry = await lookupLiveRouteRegistryDoc(buildClassUrl(classSlug, medium));
    if (regEntry?.statusCode === 301 && regEntry.toPath) {
      permanentRedirect(regEntry.toPath);
    }
    notFound();
  }

  const { taxonomy, classItem } = data;
  const navContext = await buildAppNavContext(taxonomy);
  const isHi = medium === 'hi';

  const breadcrumbs = [
    { name: isHi ? 'होम' : 'Home', href: buildHomeUrl(medium) },
    { name: classItem.name, href: buildClassUrl(classItem.slug, medium) },
  ];

  const jsonLd = buildClassJsonLd(
    medium,
    taxonomy.locale,
    classItem,
    breadcrumbs,
    navContext.availableMediums,
  );

  const pageContext: PageLanguageContext = {
    kind: 'class',
    routeMedium: medium,
    contentMedium: medium,
    classSlug: classItem.slug,
  };

  return (
    <>
      <JsonLdScript id="class-jsonld" data={jsonLd} />
      <AppShell medium={medium} navContext={navContext} pageContext={pageContext}>
        <div
          lang={taxonomy.locale}
          dir={getLanguageMeta(medium).dir}
          className="mx-auto max-w-6xl px-3 sm:px-5 pt-3 sm:pt-5 pb-6 sm:pb-10"
        >
        <Breadcrumbs items={breadcrumbs} />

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

        <ClassBookFilterList
          medium={medium}
          classSlug={classItem.slug}
          subjects={classItem.subjects}
          books={classItem.books}
        />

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
    </>
  );
}

export async function generateBookMetadata(
  medium: MediumId,
  classSlug: string,
  subjectSlug: string,
): Promise<Metadata> {
  const data = await getBookDetails(medium, classSlug, subjectSlug);
  if (!data) {
    return NOT_FOUND_METADATA;
  }

  const { taxonomy, classItem, book } = data;
  const alternatePaths = await getRouteAlternatePaths({
    type: 'book',
    classSlug: classItem.slug,
    subjectSlug: book.slug,
    bookCode: book.bookCode,
    contentMedium: book.medium,
  });

  const title = sanitizeMetaTitle(
    `${book.title} — ${classItem.name} Chapters, Notes & Solutions`,
    `${book.title} (${classItem.name})`,
    { className: classItem.name, maxLength: META_TITLE_MAX_LENGTH },
  );
  const description = sanitizeMetaDescription(
    book.description,
    `Access ${book.chapterCount} NCERT ${classItem.name} ${book.subjectName} chapters with revision notes, textbook solutions, and MCQ quizzes.`,
  );
  const canonicalUrl = getCanonicalUrl(buildBookUrl(classItem.slug, book.slug, book.medium));
  const fullTitle = `${title} | ${SITE_NAME}`;
  const ogImageUrl = buildOgImageUrl({
    title,
    subtitle: description,
    badge: `${classItem.name} · ${book.subjectName}`,
  });
  const languages = buildHreflangAlternatesFromMap(alternatePaths);
  const alternateLocale = buildOgAlternateLocales(alternatePaths, medium);

  return {
    title,
    description,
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

export async function renderBookView(
  medium: MediumId,
  classSlug: string,
  subjectSlug: string,
) {
  const data = await getBookDetails(medium, classSlug, subjectSlug);
  if (!data) {
    const regEntry = await lookupLiveRouteRegistryDoc(buildBookUrl(classSlug, subjectSlug, medium));
    if (regEntry?.statusCode === 301 && regEntry.toPath) {
      permanentRedirect(regEntry.toPath);
    }
    notFound();
  }

  const { taxonomy, classItem, book } = data;

  // Enforce single canonical root URL for `medium: 'nil'` language subjects & canonical book slugs
  const canonicalBookPath = buildBookUrl(classItem.slug, book.slug, book.medium);
  const requestedBookPath = buildBookUrl(classSlug, subjectSlug, medium);
  if (canonicalBookPath !== requestedBookPath) {
    permanentRedirect(canonicalBookPath);
  }

  const navContext = await buildAppNavContext(taxonomy);
  const isHi = medium === 'hi';

  const breadcrumbs = [
    { name: isHi ? 'होम' : 'Home', href: buildHomeUrl(medium) },
    { name: classItem.name, href: buildClassUrl(classItem.slug, medium) },
    { name: book.title, href: canonicalBookPath },
  ];

  const jsonLd = buildBookJsonLd(
    medium,
    taxonomy.locale,
    classItem,
    book,
    breadcrumbs,
    navContext.availableMediums,
  );

  const pageContext: PageLanguageContext = {
    kind: 'book',
    routeMedium: medium,
    contentMedium: book.medium,
    classSlug: classItem.slug,
    subjectSlug: book.slug,
  };

  return (
    <>
      <JsonLdScript id="book-jsonld" data={jsonLd} />
      <AppShell medium={medium} navContext={navContext} pageContext={pageContext}>
        <div
          lang={taxonomy.locale}
          dir={getLanguageMeta(medium).dir}
          className="mx-auto max-w-6xl px-3 sm:px-5 pt-3 sm:pt-5 pb-6 sm:pb-10"
        >
        <Breadcrumbs
          items={breadcrumbs}
          dynamicLangHub={book.medium === NIL_MEDIUM}
          classSlug={classItem.slug}
        />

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
              </div>
              <h1 className="mt-0.5 text-[20px] leading-[24px] tracking-[-0.025em] font-bold text-slate-900 dark:text-white">
                {book.title}
              </h1>
            </div>
          </div>
        </section>

        <section aria-labelledby="chapters-list-heading" className="mt-4 sm:mt-6">
          <div className="flex items-baseline justify-between gap-2">
            <h2
              id="chapters-list-heading"
              className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white"
            >
              {isHi ? 'क्रमबद्ध अध्याय सूची' : 'Chapters'}
            </h2>
            <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
              {book.chapters.length}{' '}
              {isHi ? 'अध्याय' : book.chapters.length === 1 ? 'Chapter' : 'Chapters'}
            </span>
          </div>

          <div className="mt-2.5 sm:mt-3.5 space-y-2 sm:space-y-2.5">
            {book.chapters.map((chapter) => (
              <ChapterRow key={chapter.chapterKey} chapter={chapter} />
            ))}
          </div>
        </section>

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
    </>
  );
}

export async function generateModuleMetadata(
  medium: MediumId,
  classSlug: string,
  subjectSlug: string,
  chapterSlug: string,
  rawModule: string,
): Promise<Metadata> {
  const moduleSlug = normalizeModuleSlug(rawModule);
  if (!moduleSlug) {
    return NOT_FOUND_METADATA;
  }

  const data = await getChapterFull(medium, classSlug, subjectSlug, chapterSlug, moduleSlug);
  if (!data) {
    return NOT_FOUND_METADATA;
  }

  const { taxonomy, classItem, book, chapter } = data;
  const hasModuleContent =
    moduleSlug === 'quiz'
      ? chapter.quizQuestions.length > 0
      : chapter.modules[moduleSlug].length > 0;
  if (!hasModuleContent) {
    return NOT_FOUND_METADATA;
  }

  const alternatePaths = await getRouteAlternatePaths({
    type: 'chapter',
    classSlug: classItem.slug,
    subjectSlug: book.slug,
    chapterSlug: chapter.chapterSlug,
    moduleSlug,
    conceptKey: chapter.conceptKey,
    contentMedium: chapter.medium,
  });

  const moduleLabel = formatModuleLabel(moduleSlug);
  const seoMeta = chapter.moduleSeo?.[moduleSlug];

  const fallbackTitle = `${chapter.title} — ${moduleLabel} (${chapter.className} ${chapter.subjectName})`;
  const title = sanitizeMetaTitle(seoMeta?.metaTitle, fallbackTitle, {
    className: chapter.className,
    maxLength: META_TITLE_MAX_LENGTH,
  });

  const fallbackDescription =
    moduleSlug === 'overview'
      ? `${moduleLabel} for NCERT ${chapter.className} ${chapter.subjectName} Chapter ${chapter.number}: ${chapter.title}. ${chapter.shortDescription}`
      : `${moduleLabel} for NCERT ${chapter.className} ${chapter.subjectName} (${chapter.bookTitle}) Chapter ${chapter.number}: ${chapter.title}.`;
  const description = sanitizeMetaDescription(seoMeta?.metaDescription, fallbackDescription);

  const canonicalUrl = getCanonicalUrl(
    buildChapterUrl(classItem.slug, book.slug, chapter.chapterSlug, moduleSlug, chapter.medium),
  );
  const fullTitle = `${title} | ${SITE_NAME}`;
  const ogImageUrl = buildOgImageUrl({
    title,
    subtitle: description,
    badge: `${chapter.className} ${chapter.subjectName} · ${moduleLabel}`,
  });
  const languages = buildHreflangAlternatesFromMap(alternatePaths);
  const alternateLocale = buildOgAlternateLocales(alternatePaths, medium);
  const isoModified = normalizeSchemaDate(chapter.updatedAt);
  const isoPublished = normalizeSchemaDate(chapter.reviewer.verifiedDate || chapter.updatedAt);

  return {
    title,
    description,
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
      type: 'article',
      ...(isoPublished ? { publishedTime: isoPublished } : {}),
      ...(isoModified ? { modifiedTime: isoModified } : {}),
      section: `${chapter.className} ${chapter.subjectName}`,
      ...(chapter.conceptTags && chapter.conceptTags.length > 0
        ? { tags: chapter.conceptTags.slice(0, 8) }
        : {}),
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

export async function renderModuleView(
  medium: MediumId,
  classSlug: string,
  subjectSlug: string,
  chapterSlug: string,
  rawModule: string,
) {
  const moduleSlug = normalizeModuleSlug(rawModule);
  if (!moduleSlug) {
    notFound();
  }

  const data = await getChapterFull(medium, classSlug, subjectSlug, chapterSlug, moduleSlug);
  if (!data) {
    const fullReqPath = buildChapterUrl(classSlug, subjectSlug, chapterSlug, moduleSlug, medium);
    const chapterBasePath = fullReqPath.replace(new RegExp(`/${moduleSlug}$`), '');
    const regEntry =
      (await lookupLiveRouteRegistryDoc(fullReqPath)) ??
      (await lookupLiveRouteRegistryDoc(chapterBasePath));
    if (regEntry?.statusCode === 301 && regEntry.toPath) {
      permanentRedirect(regEntry.toPath);
    }
    notFound();
  }

  const { taxonomy, classItem, book, chapter, prevChapter, nextChapter } = data;

  // Enforce canonical URL for module aliases (`revision-notes` -> `notes`) AND `medium: 'nil'` chapters
  const canonicalChapterPath = buildChapterUrl(
    classItem.slug,
    book.slug,
    chapter.chapterSlug,
    moduleSlug,
    chapter.medium,
  );
  const requestedPath = buildChapterUrl(classSlug, subjectSlug, chapterSlug, rawModule, medium);
  if (canonicalChapterPath !== requestedPath) {
    permanentRedirect(canonicalChapterPath);
  }

  const activeBlocks = moduleSlug === 'quiz' ? [] : chapter.modules[moduleSlug];
  const hasModuleContent =
    moduleSlug === 'quiz' ? chapter.quizQuestions.length > 0 : activeBlocks.length > 0;
  if (!hasModuleContent) {
    notFound();
  }

  const navContext = await buildAppNavContext(taxonomy);
  const isHi = medium === 'hi';
  const moduleLabel = formatModuleLabel(moduleSlug);
  const seoMeta = chapter.moduleSeo?.[moduleSlug];
  const h1Text = seoMeta?.h1 || `${chapter.title}: ${moduleLabel}`;

  const canonicalBookPath = buildBookUrl(classItem.slug, book.slug, book.medium);
  const breadcrumbs = [
    { name: isHi ? 'होम' : 'Home', href: buildHomeUrl(medium) },
    { name: classItem.name, href: buildClassUrl(classItem.slug, medium) },
    { name: book.title, href: canonicalBookPath },
    {
      name: `Ch ${chapter.number}: ${chapter.title}`,
      href: canonicalChapterPath,
    },
  ];

  const jsonLd = buildModuleJsonLd(
    chapter,
    taxonomy.locale,
    moduleSlug,
    breadcrumbs,
    navContext.availableMediums,
  );

  const tocItems =
    moduleSlug === 'quiz'
      ? extractQuizTocItems(chapter.title, chapter.quizSets, chapter.quizQuestions)
      : extractTocItems(activeBlocks);

  const publishedModules = resolvePublishedModules(chapter.availableModules);
  const currentModuleIdx = publishedModules.indexOf(moduleSlug);
  const nextStudyModule =
    currentModuleIdx >= 0 && currentModuleIdx < publishedModules.length - 1
      ? publishedModules[currentModuleIdx + 1]
      : null;

  const pageContext: PageLanguageContext = {
    kind: 'chapter',
    routeMedium: medium,
    contentMedium: chapter.medium,
    classSlug: classItem.slug,
    subjectSlug: book.slug,
    chapterSlug: chapter.chapterSlug,
    moduleSlug,
    conceptKey: chapter.conceptKey,
  };

  return (
    <>
      <JsonLdScript id="module-jsonld" data={jsonLd} />
      <AppShell medium={medium} navContext={navContext} pageContext={pageContext}>
        <ClientIslandBoundary>
          <ModuleStickyTabs
            medium={chapter.medium}
            classSlug={classItem.slug}
            className={classItem.name}
            subjectSlug={book.slug}
            subjectName={book.subjectName}
            chapterSlug={chapter.chapterSlug}
            chapterKey={chapter.chapterKey}
            chapterTitle={chapter.title}
            activeModule={moduleSlug}
            availableModules={chapter.availableModules}
          />
        </ClientIslandBoundary>

        <div
          lang={taxonomy.locale}
          dir={getLanguageMeta(medium).dir}
          className="mx-auto max-w-6xl px-2 sm:px-5 pt-2 sm:pt-5 pb-6 sm:pb-10"
        >
        <Breadcrumbs
          items={breadcrumbs}
          dynamicLangHub={chapter.medium === NIL_MEDIUM}
          classSlug={classItem.slug}
        />

        <header className="pb-2.5 sm:pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 reader-meta text-slate-500 dark:text-slate-400 font-mono-num">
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

          <h1 className="mt-1 reader-h1 font-bold text-slate-900 dark:text-white">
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

        {tocItems.length > 1 && (
          <div className="mt-2.5 lg:hidden">
            <ClientIslandBoundary>
              <CollapsibleToc items={tocItems} defaultOpen={false} compact />
            </ClientIslandBoundary>
          </div>
        )}

        <div className="mt-3.5 sm:mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-7 items-start">
          <article className="lg:col-span-8 min-w-0 space-y-4 sm:space-y-6">
            {moduleSlug === 'quiz' ? (
              <ClientIslandBoundary
                fallback={
                  <QuizSeoQuestionBank
                    chapterTitle={chapter.title}
                    quizSets={chapter.quizSets}
                    questions={chapter.quizQuestions}
                  />
                }
              >
                <QuizRunner
                  chapterKey={chapter.chapterKey}
                  chapterTitle={chapter.title}
                  quizSets={chapter.quizSets}
                  questions={chapter.quizQuestions}
                  notesHref={buildChapterUrl(
                    classItem.slug,
                    book.slug,
                    chapter.chapterSlug,
                    pickChapterTargetModule('notes', chapter.availableModules),
                    chapter.medium,
                  )}
                  solutionsHref={buildChapterUrl(
                    classItem.slug,
                    book.slug,
                    chapter.chapterSlug,
                    pickChapterTargetModule('solutions', chapter.availableModules),
                    chapter.medium,
                  )}
                >
                  <QuizSeoQuestionBank
                    chapterTitle={chapter.title}
                    quizSets={chapter.quizSets}
                    questions={chapter.quizQuestions}
                  />
                </QuizRunner>
              </ClientIslandBoundary>
            ) : (
              <ContentBlockRenderer blocks={activeBlocks} />
            )}

            {nextStudyModule && (
              <div className="pt-1">
                <Link
                  href={buildChapterUrl(
                    classItem.slug,
                    book.slug,
                    chapter.chapterSlug,
                    nextStudyModule,
                    chapter.medium,
                  )}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-indigo-200/80 bg-indigo-50/45 px-3 py-3 sm:px-4 sm:py-3.5 transition-colors hover:border-indigo-300 hover:bg-indigo-50/80 dark:border-indigo-900/70 dark:bg-indigo-950/30 dark:hover:border-indigo-700"
                >
                  <div className="min-w-0">
                    <p className="reader-meta font-medium text-indigo-700 dark:text-indigo-300">
                      {isHi ? `अध्याय ${chapter.number} का अगला चरण` : `Continue Chapter ${chapter.number}`}
                    </p>
                    <p className="mt-0.5 font-display reader-q font-semibold text-slate-900 dark:text-white truncate">
                      {formatModuleLabel(nextStudyModule)}
                    </p>
                  </div>
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white transition-transform group-hover:translate-x-0.5 dark:bg-indigo-500 dark:text-slate-950">
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </span>
                </Link>
              </div>
            )}

            <div>
              <ReviewerBadge reviewer={chapter.reviewer} moduleLabel={moduleLabel} />
            </div>

            <nav
              aria-label="Chapter sequence navigation"
              className="pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3"
            >
              {prevChapter ? (
                <Link
                  href={buildChapterUrl(
                    classItem.slug,
                    book.slug,
                    prevChapter.chapterSlug,
                    pickChapterTargetModule(moduleSlug, prevChapter.availableModules),
                    prevChapter.medium,
                  )}
                  className="group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2.5 sm:p-3 transition-colors hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-indigo-700"
                >
                  <ArrowLeft
                    className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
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
                  href={buildChapterUrl(
                    classItem.slug,
                    book.slug,
                    nextChapter.chapterSlug,
                    pickChapterTargetModule(moduleSlug, nextChapter.availableModules),
                    nextChapter.medium,
                  )}
                  className="group flex items-center justify-end gap-2.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2.5 sm:p-3 text-right transition-colors hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-indigo-700"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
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
                  href={canonicalBookPath}
                  className="group flex items-center justify-end gap-2.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2.5 sm:p-3 text-right transition-colors hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-indigo-700"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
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

          <aside className="lg:col-span-4 lg:sticky lg:top-26 space-y-3.5 sm:space-y-4">
            <div className="hidden lg:block">
              <ClientIslandBoundary>
                <CollapsibleToc items={tocItems} />
              </ClientIslandBoundary>
            </div>

            <div
              data-nosnippet="true"
              className="rounded-xl border border-slate-200 bg-white px-2.5 py-3 sm:p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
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
                        href={buildChapterUrl(
                          classItem.slug,
                          book.slug,
                          ch.chapterSlug,
                          pickChapterTargetModule(moduleSlug, ch.availableModules),
                          ch.medium,
                        )}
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
    </>
  );
}
