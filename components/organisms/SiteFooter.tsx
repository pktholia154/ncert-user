'use client';

import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, BookOpen, Compass, Globe, Layers } from 'lucide-react';
import type { AppNavContext } from '@/lib/data/firestore-reader';
import {
  buildExploreUrl,
  buildHomeUrl,
  buildProfileUrl,
  buildSavedUrl,
  type MediumId,
} from '@/lib/i18n/languages';
import { SITE_BRAND_MARK, SITE_LOGO_PATH, SITE_NAME } from '@/lib/seo/structured-data';

interface SiteFooterProps {
  medium: MediumId;
  navContext?: AppNavContext;
}

export function SiteFooter({ medium, navContext }: SiteFooterProps) {
  const isHi = medium === 'hi';
  const homeHref = buildHomeUrl(medium);
  const exploreHref = buildExploreUrl(medium);
  const savedHref = buildSavedUrl(medium);
  const profileHref = buildProfileUrl(medium);

  const footerClasses = navContext?.footerClasses ?? [];
  const footerBooks = navContext?.footerBooks ?? [];
  const footerMediums =
    navContext?.footerMediums && navContext.footerMediums.length > 0
      ? navContext.footerMediums
      : [{ code: 'en' as MediumId, href: '/', label: 'English Medium', nativeLabel: 'English' }];
  const stats = navContext?.stats;
  const currentYear = 2026;

  return (
    <footer
      aria-label={isHi ? 'साइट फ़ुटर और पाठ्यक्रम निर्देशिका' : 'Site footer and curriculum directory'}
      className="border-t border-slate-200/90 bg-slate-50/80 text-slate-600 dark:border-slate-800/90 dark:bg-slate-950/70 dark:text-slate-400 pb-24 md:pb-10"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-5 pt-10 sm:pt-12">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          {/* Column 1: Brand Authority & Curriculum Summary */}
          <div className="sm:col-span-2 lg:col-span-4 space-y-3.5">
            <Link
              href={homeHref}
              prefetch={false}
              className="inline-flex items-center gap-2.5 group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 rounded-lg"
            >
              <Image
                src={SITE_LOGO_PATH}
                alt={`${SITE_NAME} (${SITE_BRAND_MARK})`}
                width={40}
                height={40}
                referrerPolicy="no-referrer"
                className="h-10 w-10 rounded-lg object-contain border border-slate-200/80 bg-[#f3f4fc] p-0.5 dark:border-slate-700/80 shrink-0"
              />
              <div className="leading-tight">
                <span className="block font-display text-base font-bold tracking-tight text-slate-900 group-hover:text-indigo-700 dark:text-white dark:group-hover:text-indigo-300 transition-colors">
                  {SITE_NAME}
                </span>
                <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {SITE_BRAND_MARK} · {isHi ? 'CBSE पाठ्यक्रम पुस्तकालय' : 'CBSE Curriculum Library'}
                </span>
              </div>
            </Link>

            <p className="text-xs sm:text-[13px] leading-relaxed text-slate-600 dark:text-slate-400 max-w-sm">
              {isHi
                ? 'कक्षा 6 से 12 के लिए सुव्यवस्थित NCERT अध्ययन संसाधन—संक्षिप्त अध्याय सारांश, पुनरावृत्ति नोट्स, पाठ्यपुस्तक अभ्यास हल, महत्वपूर्ण प्रश्न और परीक्षा-आधारित MCQ क्विज़।'
                : 'Structured NCERT & CBSE study hub offering chapter overviews, revision notes, textbook exercise solutions, board-level important questions, and tiered MCQ quizzes.'}
            </p>

            {stats && stats.chapters > 0 && (
              <p className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                {stats.classes} {isHi ? 'कक्षाएँ' : stats.classes === 1 ? 'Class' : 'Classes'}
                {' · '}
                {stats.books} {isHi ? 'पुस्तकें' : stats.books === 1 ? 'Book' : 'Books'}
                {' · '}
                {stats.chapters} {isHi ? 'अध्याय' : stats.chapters === 1 ? 'Chapter' : 'Chapters'}
                {stats.quizzes > 0
                  ? ` · ${stats.quizzes} ${isHi ? 'MCQ प्रश्न' : 'MCQs'}`
                  : ''}
              </p>
            )}
          </div>

          {/* Column 2: Classes Directory */}
          <nav
            aria-label={isHi ? 'NCERT कक्षा निर्देशिका' : 'NCERT Classes Directory'}
            className="lg:col-span-3 space-y-3"
          >
            <h2 className="flex items-center gap-1.5 font-display text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              <Layers className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <span>{isHi ? 'NCERT कक्षाएँ' : 'NCERT Classes'}</span>
            </h2>
            <ul className="space-y-1.5 text-[13px]">
              {footerClasses.map((cls) => (
                <li key={cls.href}>
                  <Link
                    href={cls.href}
                    className="inline-flex items-baseline justify-between gap-2 py-0.5 text-slate-600 hover:text-indigo-700 dark:text-slate-400 dark:hover:text-indigo-300 transition-colors"
                  >
                    <span>
                      {isHi ? `${cls.name} NCERT समाधान` : `${cls.name} NCERT`}
                    </span>
                    <span className="font-mono-num text-[11px] text-slate-400 dark:text-slate-500">
                      {cls.chapterCount} {isHi ? 'अध्याय' : cls.chapterCount === 1 ? 'ch' : 'chs'}
                    </span>
                  </Link>
                </li>
              ))}
              <li className="pt-1">
                <Link
                  href={exploreHref}
                  className="inline-flex items-center gap-1 py-0.5 text-xs font-semibold text-indigo-700 hover:text-indigo-800 dark:text-indigo-300 dark:hover:text-indigo-200 transition-colors"
                >
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isHi ? 'सभी अध्याय एक्सप्लोर करें' : 'Explore All Chapters'}</span>
                </Link>
              </li>
            </ul>
          </nav>

          {/* Column 3: Popular Textbooks & Subjects */}
          <nav
            aria-label={isHi ? 'प्रमुख NCERT पुस्तकें' : 'Popular NCERT Textbooks'}
            className="lg:col-span-3 space-y-3"
          >
            <h2 className="flex items-center gap-1.5 font-display text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              <BookOpen className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <span>{isHi ? 'प्रमुख विषय और पुस्तकें' : 'Popular Textbooks'}</span>
            </h2>
            {footerBooks.length > 0 ? (
              <ul className="space-y-1.5 text-[13px]">
                {footerBooks.map((book) => (
                  <li key={book.href}>
                    <Link
                      href={book.href}
                      className="inline-flex items-center gap-1 py-0.5 text-slate-600 hover:text-indigo-700 dark:text-slate-400 dark:hover:text-indigo-300 transition-colors"
                    >
                      <span className="truncate">{book.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isHi
                  ? 'प्रकाशित पुस्तकें यहाँ स्वतः जुड़ जाएँगी।'
                  : 'Published NCERT textbooks appear here automatically.'}
              </p>
            )}
          </nav>

          {/* Column 4: Study Mediums & Resources */}
          <nav
            aria-label={isHi ? 'अध्ययन माध्यम और संसाधन' : 'Study Mediums and Resources'}
            className="lg:col-span-2 space-y-3"
          >
            <h2 className="flex items-center gap-1.5 font-display text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              <Globe className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <span>{isHi ? 'माध्यम व संसाधन' : 'Mediums & Tools'}</span>
            </h2>
            <ul className="space-y-1.5 text-[13px]">
              {footerMediums.map((m) => (
                <li key={m.href}>
                  <Link
                    href={m.href}
                    hrefLang={m.code}
                    className="inline-flex items-center gap-1 py-0.5 text-slate-600 hover:text-indigo-700 dark:text-slate-400 dark:hover:text-indigo-300 transition-colors"
                  >
                    <span>{m.label}</span>
                  </Link>
                </li>
              ))}
              <li className="pt-1.5 border-t border-slate-200/70 dark:border-slate-800/70">
                <Link
                  href={savedHref}
                  rel="nofollow"
                  prefetch={false}
                  className="inline-flex items-center gap-1 py-0.5 text-slate-600 hover:text-indigo-700 dark:text-slate-400 dark:hover:text-indigo-300 transition-colors"
                >
                  <span>{isHi ? 'सहेजे गए अध्याय' : 'Saved Chapters'}</span>
                </Link>
              </li>
              <li>
                <Link
                  href={profileHref}
                  rel="nofollow"
                  prefetch={false}
                  className="inline-flex items-center gap-1 py-0.5 text-slate-600 hover:text-indigo-700 dark:text-slate-400 dark:hover:text-indigo-300 transition-colors"
                >
                  <span>{isHi ? 'अध्ययन प्रगति' : 'Study Progress'}</span>
                </Link>
              </li>
              <li>
                <a
                  href="/sitemap.xml"
                  className="inline-flex items-center gap-1 py-0.5 text-slate-600 hover:text-indigo-700 dark:text-slate-400 dark:hover:text-indigo-300 transition-colors"
                >
                  <span>XML Sitemap</span>
                  <ArrowUpRight className="h-3 w-3 opacity-70" aria-hidden="true" />
                </a>
              </li>
            </ul>
          </nav>
        </div>

        {/* Bottom Editorial & Attribution Bar */}
        <div className="mt-8 pt-5 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
          <div className="space-y-1">
            <p className="font-medium text-slate-700 dark:text-slate-300">
              © {currentYear} {SITE_NAME} ({SITE_BRAND_MARK}).{' '}
              {isHi
                ? 'स्वतंत्र शैक्षिक अध्ययन संसाधन।'
                : 'All rights reserved.'}
            </p>
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {isHi
                ? 'अस्वीकरण: यह वेबसाइट आधिकारिक NCERT और CBSE पाठ्यक्रम के अनुरूप एक स्वतंत्र शैक्षिक मंच है तथा NCERT या CBSE से आधिकारिक रूप से संबद्ध नहीं है।'
                : 'Disclaimer: Independent educational study platform aligned with official NCERT & CBSE textbooks; not officially affiliated with NCERT or CBSE.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 shrink-0">
            <Link
              href={exploreHref}
              className="hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
            >
              {isHi ? 'पाठ्यक्रम निर्देशिका' : 'Curriculum Index'}
            </Link>
            <a
              href="/sitemap.xml"
              className="hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
            >
              Sitemap
            </a>
            <a
              href="/robots.txt"
              className="hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
            >
              Robots
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
