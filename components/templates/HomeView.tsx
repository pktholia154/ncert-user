import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  HelpCircle,
  Sparkles,
} from 'lucide-react';
import { notFound } from 'next/navigation';
import { AppShell } from '@/components/organisms/AppShell';
import { ClientIslandBoundary } from '@/components/atoms/ClientIslandBoundary';
import { HtmlLangSync } from '@/components/atoms/HtmlLangSync';
import { JsonLdScript } from '@/components/atoms/JsonLdScript';
import { ClassCard } from '@/components/molecules/ClassCard';
import { ContinueReadingCard } from '@/components/molecules/ContinueReadingCard';
import { HomeSearchToolbar } from '@/components/molecules/HomeSearchToolbar';
import {
  DEFAULT_LANG,
  LANGUAGE_META,
  buildBookUrl,
  buildExploreUrl,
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
    ? `${taxonomy.stats.classes} कक्षाएँ, ${taxonomy.stats.books} पुस्तकें और ${taxonomy.stats.chapters} प्रकाशित अध्याय—NCERT/CBSE हिन्दी माध्यम अध्ययन हब।`
    : `Study ${taxonomy.stats.classes} NCERT ${taxonomy.stats.classes === 1 ? 'class' : 'classes'}, ${taxonomy.stats.books} ${taxonomy.stats.books === 1 ? 'textbook' : 'textbooks'}, and ${taxonomy.stats.chapters} published ${taxonomy.stats.chapters === 1 ? 'chapter' : 'chapters'} with revision notes, textbook solutions, and MCQ quizzes in ${taxonomy.label}.`;
  const description = sanitizeMetaDescription(rawDescription, rawDescription);

  const canonicalUrl = getCanonicalUrl(buildHomeUrl(medium));
  const fullTitle = `${title} | ${SITE_NAME}`;
  const ogImageUrl = buildOgImageUrl({
    title,
    subtitle: description,
    badge: `${SITE_NAME} · ${taxonomy.label}`,
  });
  const languages = isEmpty ? {} : buildHreflangAlternatesFromMap(alternatePaths);
  const alternateLocale = isEmpty ? [] : buildOgAlternateLocales(alternatePaths, medium);

  return {
    title,
    description,
    robots: isEmpty
      ? { index: false, follow: true }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            'max-image-preview': 'large',
            'max-snippet': -1,
            'max-video-preview': -1,
          },
        },
    alternates: {
      canonical: canonicalUrl,
      ...(Object.keys(languages).length > 0 ? { languages } : {}),
    },
    openGraph: {
      title: fullTitle,
      description,
      url: canonicalUrl,
      siteName: SITE_NAME,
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
    other: {
      'content-language': medium,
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
  const langMeta = getLanguageMeta(medium);

  const homeHref = buildHomeUrl(medium);
  const exploreHref = buildExploreUrl(medium);
  const breadcrumbs = [{ name: isHi ? 'होम' : 'Home', href: homeHref }];
  const jsonLd = buildHomeJsonLd(taxonomy, breadcrumbs, navContext.availableMediums);

  const pageContext: PageLanguageContext = {
    kind: 'home',
    routeMedium: medium,
    contentMedium: medium,
  };

  // Curated flat list of canonical textbook links across all published classes (shallow 1-click crawl graph)
  const featuredBooks: Array<{
    key: string;
    href: string;
    title: string;
    className: string;
    subjectName: string;
    chapterCount: number;
    quizCount: number;
  }> = [];
  const seenBookHrefs = new Set<string>();
  for (const cls of taxonomy.classes) {
    for (const book of cls.books) {
      const href = buildBookUrl(cls.slug, book.slug, book.medium);
      if (seenBookHrefs.has(href)) continue;
      seenBookHrefs.add(href);
      featuredBooks.push({
        key: `${cls.slug}_${book.id}`,
        href,
        title: book.title,
        className: cls.name,
        subjectName: book.subjectName,
        chapterCount: book.chapterCount,
        quizCount: book.quizCount,
      });
      if (featuredBooks.length >= 12) break;
    }
    if (featuredBooks.length >= 12) break;
  }

  const studyModules = isHi
    ? [
        {
          icon: Sparkles,
          title: 'अध्याय सारांश',
          detail: 'प्रत्येक अध्याय का त्वरित अवलोकन, मुख्य अवधारणाएँ और परीक्षा भार।',
        },
        {
          icon: FileText,
          title: 'रिवीज़न नोट्स',
          detail: 'संक्षिप्त बुलेट नोट्स, KaTeX सूत्र, वैज्ञानिक आरेख और तुलना तालिकाएँ।',
        },
        {
          icon: CheckCircle2,
          title: 'NCERT अभ्यास हल',
          detail: 'पाठ के भीतर और अध्याय के अंत के सभी प्रश्नों के चरणबद्ध उत्तर।',
        },
        {
          icon: HelpCircle,
          title: 'महत्वपूर्ण प्रश्न',
          detail: 'CBSE बोर्ड पैटर्न पर आधारित अति लघु, लघु, दीर्घ और केस-स्टडी प्रश्न।',
        },
        {
          icon: ClipboardCheck,
          title: 'MCQ अभ्यास क्विज़',
          detail: 'फ़ाउंडेशन, बोर्ड और प्रतियोगी स्तर के बहुविकल्पीय प्रश्न व्याख्या सहित।',
        },
      ]
    : [
        {
          icon: Sparkles,
          title: 'Chapter Overviews',
          detail: 'Answer-first chapter summaries, key takeaways, and syllabus scope.',
        },
        {
          icon: FileText,
          title: 'Revision Notes',
          detail: 'Structured study notes, KaTeX formulas, labelled diagrams, and tables.',
        },
        {
          icon: CheckCircle2,
          title: 'NCERT Solutions',
          detail: 'Step-by-step answers for every in-text activity and back-exercise question.',
        },
        {
          icon: HelpCircle,
          title: 'Important Questions',
          detail: 'CBSE exam-ready short, long, assertion-reason, and case-study banks.',
        },
        {
          icon: ClipboardCheck,
          title: 'Tiered MCQ Quizzes',
          detail: 'Foundation, Board, and Competitive quizzes with instant explanations.',
        },
      ];

  return (
    <>
      <HtmlLangSync lang={medium} dir={langMeta.dir} />
      <JsonLdScript id="home-jsonld" data={jsonLd} />
      <AppShell medium={medium} navContext={navContext} pageContext={pageContext}>
        <div
          lang={medium}
          dir={langMeta.dir}
          className="mx-auto max-w-6xl px-3 sm:px-5 pt-3.5 sm:pt-6 pb-6 sm:pb-10"
        >
          {/* Section 1: Full-width curriculum search bar on all devices */}
          <section aria-label="Search NCERT curriculum">
            <ClientIslandBoundary>
              <HomeSearchToolbar medium={medium} searchIndex={searchIndex} />
            </ClientIslandBoundary>
          </section>

          {/* Section 2: Answer-first H1 positioned near top of DOM before all H2 sections */}
          <section aria-labelledby="hub-heading" className="mt-3 sm:mt-4">
            <h1
              id="hub-heading"
              className="w-full text-[16px] leading-[25px] tracking-[-0.025em] font-normal text-[#23262d] dark:text-white"
            >
              {isHi
                ? 'NCERT/CBSE समाधान, नोट्स, पुस्तकें, प्रश्न बैंक, क्विज़, पिछले वर्षों के प्रश्नपत्र और एक्ज़ेम्पलर एक ही स्थान पर'
                : 'NCERT/CBSE Solutions, Notes, Books, Question Bank, Quiz, Previous Papers PYQ and Exemplars at one place'}
            </h1>
          </section>

          {/* Section 3: Curriculum Stats & Continue Reading Dashboard */}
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

          {/* Section 4: Browse by Class */}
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

          {/* Section 5: Direct Crawlable Textbooks & Subjects Index (Shallow Link Graph) */}
          {featuredBooks.length > 0 && (
            <section
              aria-labelledby="textbooks-directory-heading"
              className="mt-7 sm:mt-10 pt-6 border-t border-slate-200/80 dark:border-slate-800/80"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2
                    id="textbooks-directory-heading"
                    className="fluid-h2 font-bold text-slate-900 dark:text-white"
                  >
                    {isHi ? 'प्रकाशित NCERT पुस्तकें और विषय' : 'NCERT Textbooks & Subjects'}
                  </h2>
                  <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    {isHi
                      ? 'प्रत्येक आधिकारिक पाठ्यपुस्तक के अध्याय-वार नोट्स, अभ्यास हल और क्विज़ सीधे खोलें।'
                      : 'Jump directly into chapter-wise notes, NCERT exercise solutions, and MCQ drills by textbook.'}
                  </p>
                </div>
                <Link
                  href={exploreHref}
                  className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-indigo-700 hover:text-indigo-800 dark:text-indigo-300 dark:hover:text-indigo-200 shrink-0"
                >
                  <span>{isHi ? 'सभी अध्याय देखें' : 'Browse all chapters'}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 sm:gap-3">
                {featuredBooks.map((book) => (
                  <Link
                    key={book.key}
                    href={book.href}
                    className="group flex items-start justify-between gap-3 rounded-xl border border-slate-200/90 bg-white px-3.5 py-3 transition-colors hover:border-indigo-300 hover:bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-indigo-700/70 dark:hover:bg-slate-900"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {book.className} · {book.subjectName}
                      </p>
                      <h3 className="mt-0.5 font-display text-sm font-semibold text-slate-900 group-hover:text-indigo-700 dark:text-slate-100 dark:group-hover:text-indigo-300 truncate">
                        {book.title}
                      </h3>
                      <p className="mt-1 font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                        {book.chapterCount}{' '}
                        {isHi ? 'अध्याय' : book.chapterCount === 1 ? 'Chapter' : 'Chapters'}
                        {book.quizCount > 0
                          ? ` · ${book.quizCount} ${isHi ? 'MCQ' : 'MCQs'}`
                          : ''}
                      </p>
                    </div>
                    <BookOpen
                      className="h-4 w-4 mt-1 shrink-0 text-slate-400 group-hover:text-indigo-600 dark:text-slate-500 dark:group-hover:text-indigo-400 transition-colors"
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Section 6: Visible, Crawlable NCERT/CBSE Study Modules & Curriculum Overview */}
          <section
            aria-labelledby="study-modules-heading"
            className="mt-7 sm:mt-10 pt-6 border-t border-slate-200/80 dark:border-slate-800/80"
          >
            <div className="max-w-3xl">
              <p className="text-[11px] sm:text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                {isHi ? `${SITE_NAME} पाठ्यक्रम पुस्तकालय · लाइव CBSE सिलेबस` : `${SITE_NAME} Library · Live CBSE Syllabus`}
              </p>
              <h2
                id="study-modules-heading"
                className="mt-1 fluid-h2 font-bold text-slate-900 dark:text-white"
              >
                {isHi
                  ? 'प्रत्येक NCERT अध्याय के लिए 5 सुव्यवस्थित अध्ययन मॉड्यूल'
                  : 'Five Structured Study Modules for Every NCERT Chapter'}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {isHi
                  ? 'प्रत्येक प्रकाशित अध्याय को नवीनतम NCERT और CBSE बोर्ड पाठ्यक्रम के अनुसार पाँच समर्पित अनुभागों में तैयार किया गया है—ताकि छात्र एक ही अध्याय पृष्ठ से अवधारणा, अभ्यास हल और परीक्षा रिवीज़न पूरा कर सकें।'
                  : 'Every published chapter follows the latest NCERT and CBSE syllabus across five dedicated formats, helping students move seamlessly from conceptual overview and revision notes to complete textbook solutions and exam drills.'}
              </p>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {studyModules.map((mod) => {
                const Icon = mod.icon;
                return (
                  <article
                    key={mod.title}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 dark:border-slate-800/80 dark:bg-slate-900/40"
                  >
                    <Icon
                      className="h-4 w-4 text-indigo-600 dark:text-indigo-400"
                      aria-hidden="true"
                    />
                    <h3 className="mt-2 font-display text-xs sm:text-[13px] font-semibold text-slate-900 dark:text-white">
                      {mod.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {mod.detail}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      </AppShell>
    </>
  );
}
