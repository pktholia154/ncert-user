import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { AppShell } from '@/components/organisms/AppShell';
import { JsonLdScript } from '@/components/atoms/JsonLdScript';
import { ClassCard } from '@/components/molecules/ClassCard';
import { ContinueReadingCard } from '@/components/molecules/ContinueReadingCard';
import { HomeSearchToolbar } from '@/components/molecules/HomeSearchToolbar';
import {
  buildAppNavContext,
  buildSearchIndex,
  getAvailableMediumsForRoute,
  getTaxonomyByMedium,
  isValidMedium,
} from '@/lib/data/firestore-reader';
import {
  buildHomeJsonLd,
  buildOgImageUrl,
  getCanonicalUrl,
  getHreflangAlternates,
  sanitizeMetaDescription,
  sanitizeMetaTitle,
  SITE_NAME,
} from '@/lib/seo/structured-data';

export const revalidate = 300;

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
      ? `NCERT नोट्स, हल और MCQ क्विज़ (${taxonomy.nativeLabel})`
      : `NCERT Notes, Textbook Solutions & MCQ Quizzes (${taxonomy.label})`;
  const title = sanitizeMetaTitle(rawTitle, `NCERT Curriculum Hub (${taxonomy.label})`);

  const rawDescription =
    medium === 'hi'
      ? `${taxonomy.stats.classes} कक्षाएँ, ${taxonomy.stats.chapters} अध्याय और ${taxonomy.stats.quizzes} अभ्यास MCQ प्रश्न—NCERT हिन्दी माध्यम अध्ययन हब।`
      : `Study ${taxonomy.stats.classes} NCERT ${taxonomy.stats.classes === 1 ? 'class' : 'classes'}, ${taxonomy.stats.books} ${taxonomy.stats.books === 1 ? 'textbook' : 'textbooks'}, ${taxonomy.stats.chapters} published ${taxonomy.stats.chapters === 1 ? 'chapter' : 'chapters'}, and ${taxonomy.stats.quizzes} tiered MCQ quizzes in ${taxonomy.label}.`;
  const description = sanitizeMetaDescription(rawDescription, rawDescription);

  const canonicalUrl = getCanonicalUrl(`/${medium}`);
  const fullTitle = `${title} | ${SITE_NAME}`;
  const ogImageUrl = buildOgImageUrl({
    title,
    subtitle: description,
    badge: `NCERT+ · ${taxonomy.label}`,
  });

  return {
    title,
    description,
    robots: isEmpty ? { index: false, follow: true } : { index: true, follow: true },
    alternates: {
      canonical: canonicalUrl,
      ...(availableMediums.length > 0
        ? { languages: getHreflangAlternates('', availableMediums) }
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

export default async function MediumHomePage({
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
  const searchIndex = buildSearchIndex(taxonomy);
  const isHi = medium === 'hi';
  const featuredChapter = taxonomy.classes[0]?.books[0]?.chapters[0] ?? null;

  const breadcrumbs = [{ name: isHi ? 'होम' : 'Home', href: `/${medium}` }];
  const jsonLd = buildHomeJsonLd(taxonomy, breadcrumbs);

  return (
    <AppShell medium={medium} navContext={navContext}>
      <JsonLdScript id="home-jsonld" data={jsonLd} />

      <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-8 sm:pt-10 pb-12">
        {/* Hero & Unified Search Header */}
        <section aria-labelledby="hub-heading">
          <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            {isHi ? 'NCERT+ पाठ्यक्रम पुस्तकालय · CBSE संस्करण' : 'NCERT+ Curriculum Library · Live CBSE Syllabus'}
          </p>
          <h1
            id="hub-heading"
            className="mt-2 fluid-h1 font-bold text-slate-900 dark:text-white max-w-3xl"
          >
            {isHi
              ? 'NCERT के लिए सुव्यवस्थित नोट्स, हल और MCQ अभ्यास'
              : 'Structured NCERT Notes, Textbook Solutions & Tiered Quizzes'}
          </h1>
          <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-300 max-w-2xl">
            {isHi
              ? 'प्रत्येक प्रकाशित अध्याय के लिए त्वरित सारांश, KaTeX सूत्र, वैज्ञानिक आरेख, चरणबद्ध NCERT अभ्यास हल और परीक्षा-आधारित MCQ क्विज़।'
              : 'Every published chapter organized into concise overviews, structured revision notes, visual charts and diagrams, complete NCERT solutions, CBSE important questions, and tiered MCQ quizzes.'}
          </p>

          <div className="mt-6">
            <HomeSearchToolbar
              medium={medium}
              searchIndex={searchIndex}
              hasHindiContent={navContext.hasHindiContent}
            />
          </div>
        </section>

        {/* Mini Dashboard: Live Study Counts + Continue Reading Card */}
        <section
          aria-label="Curriculum overview and study dashboard"
          className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch"
        >
          <div className="lg:col-span-5 grid grid-cols-2 gap-3.5">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/60 flex flex-col justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isHi ? 'प्रकाशित कक्षाएँ' : 'Published Classes'}
              </span>
              <p className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                {taxonomy.stats.classes}
              </p>
              <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {taxonomy.classes.length > 0
                  ? taxonomy.classes.map((c) => c.name).join(', ')
                  : isHi
                    ? 'शीघ्र उपलब्ध'
                    : 'Awaiting publish'}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/60 flex flex-col justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isHi ? 'पाठ्यपुस्तकें' : 'Textbooks'}
              </span>
              <p className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                {taxonomy.stats.books}
              </p>
              <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {isHi ? 'आधिकारिक NCERT' : 'Official NCERT titles'}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/60 flex flex-col justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isHi ? 'अध्याय मॉड्यूल' : 'Chapters'}
              </span>
              <p className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                {taxonomy.stats.chapters}
              </p>
              <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {isHi ? '5 मॉड्यूल प्रति अध्याय' : '5 modules per chapter'}
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/60 flex flex-col justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isHi ? 'अभ्यास MCQ' : 'Quiz Questions'}
              </span>
              <p className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-indigo-700 dark:text-indigo-300">
                {taxonomy.stats.quizzes}
              </p>
              <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {isHi ? 'त्रि-स्तरीय प्रश्न' : 'Easy · Moderate · HOTS'}
              </span>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col">
            <div className="flex-1 grid">
              <ContinueReadingCard medium={medium} featuredChapter={featuredChapter} />
            </div>
          </div>
        </section>

        {/* Responsive Grid of Class Boxes */}
        <section aria-labelledby="classes-grid-heading" className="mt-12">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2
                id="classes-grid-heading"
                className="fluid-h2 font-bold text-slate-900 dark:text-white"
              >
                {isHi ? 'अपनी कक्षा चुनें' : 'Browse by Class'}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {isHi
                  ? 'प्रत्येक कक्षा में संपूर्ण पुस्तक सूची, अध्याय नोट्स और बोर्ड परीक्षा प्रश्नोत्तरी उपलब्ध है।'
                  : 'Select your grade to access subject filters, sequential chapter guides, and timed quizzes.'}
              </p>
            </div>
            <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
              {taxonomy.nativeLabel} · {taxonomy.classes.length}{' '}
              {isHi ? 'कक्षाएँ' : taxonomy.classes.length === 1 ? 'Class' : 'Classes'}
            </span>
          </div>

          {taxonomy.classes.length > 0 ? (
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {taxonomy.classes.map((cls) => (
                <ClassCard key={cls.id} medium={medium} classItem={cls} />
              ))}
            </div>
          ) : (
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-8 text-center dark:border-slate-800 dark:bg-slate-900/60">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {isHi
                  ? 'हिन्दी माध्यम में अभी कोई अध्याय प्रकाशित नहीं है'
                  : 'No published chapters found in this medium yet'}
              </h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                {isHi
                  ? 'नए हिन्दी माध्यम NCERT अध्याय प्रकाशित होते ही यहाँ स्वतः दिखाई देंगे। अभी अंग्रेज़ी माध्यम की प्रकाशित कक्षाएँ देखें।'
                  : 'New chapters will appear here automatically as soon as they are published.'}
              </p>
              {isHi && (
                <Link
                  href="/en"
                  className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950"
                >
                  <span>Explore English Medium</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
