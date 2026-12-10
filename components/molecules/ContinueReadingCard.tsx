'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Bookmark, BookmarkCheck, CheckCircle2, PlayCircle } from 'lucide-react';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import { buildSavedUrl } from '@/lib/i18n/languages';
import type { ChapterSummaryDTO, MediumId } from '@/lib/types/curriculum';

interface ContinueReadingCardProps {
  medium: MediumId;
  featuredChapter?: ChapterSummaryDTO | null;
}

function buildModuleHrefFromSaved(baseHref: string, targetModule: string): string {
  const clean = baseHref.replace(/\/+$/, '');
  if (/\/(overview|notes|solutions|important-questions|quiz)$/.test(clean)) {
    return clean.replace(/\/(overview|notes|solutions|important-questions|quiz)$/, `/${targetModule}`);
  }
  return clean;
}

export function ContinueReadingCard({
  medium,
  featuredChapter = null,
}: ContinueReadingCardProps) {
  const { progressList, bookmarks, quizAttempts } = useStudyApp();
  const isHi = medium === 'hi';
  const savedHref = buildSavedUrl(medium);

  const completedCount = progressList.filter((p) => p.completed).length;
  const avgAccuracy =
    quizAttempts.length > 0
      ? Math.round(
          quizAttempts.reduce((acc, item) => acc + item.accuracyPercent, 0) /
            quizAttempts.length,
        )
      : null;

  // Demo Continue Reading Banner for visitors who have not saved/bookmarked a chapter yet
  if (bookmarks.length === 0) {
    const sampleTitle = featuredChapter
      ? `Ch ${featuredChapter.number}: ${featuredChapter.title}`
      : isHi
        ? 'अध्याय 1: रासायनिक अभिक्रियाएँ एवं समीकरण'
        : 'Ch 1: Chemical Reactions and Equations';
    const sampleMeta = featuredChapter
      ? `${featuredChapter.className} · ${featuredChapter.subjectName}`
      : isHi
        ? 'कक्षा 10 · विज्ञान'
        : 'Class 10 · Science';

    return (
      <section
        aria-label="Save Your Chapter — Continue Reading Preview"
        data-nosnippet="true"
        className="flex"
      >
        <Link
          href={savedHref}
          className="group flex flex-1 flex-col justify-between rounded-xl border border-indigo-200/90 bg-gradient-to-br from-indigo-50/75 via-white to-slate-50/70 p-3 sm:p-4 transition-all duration-150 hover:border-indigo-400 hover:shadow-[0_6px_20px_rgba(79,70,229,0.10)] dark:border-indigo-500/35 dark:from-indigo-950/45 dark:via-slate-900/90 dark:to-slate-900 dark:hover:border-indigo-400/70"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{isHi ? 'पढ़ना जारी रखें · डेमो' : 'Continue Reading · Demo'}</span>
              </span>
              <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                {isHi ? '0 सहेजे गए' : '0 saved'}
              </span>
            </div>

            <h2 className="mt-1 font-display text-[16px] sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors">
              {isHi ? 'अपना अध्याय सहेजें' : 'Save Your Chapter'}
            </h2>

            {/* Compact visual preview of how a pinned chapter appears */}
            <div className="mt-2.5 rounded-lg border border-dashed border-indigo-200/90 bg-white/85 px-2.5 py-2 dark:border-indigo-500/30 dark:bg-slate-900/70">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                  {sampleTitle}
                </p>
                <span className="shrink-0 font-mono-num text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                  45%
                </span>
              </div>
              <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {sampleMeta} · {isHi ? 'उदाहरण पूर्वावलोकन' : 'Sample preview'}
              </p>
              <div
                className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-indigo-100 dark:bg-slate-800"
                aria-hidden="true"
              >
                <div className="h-full w-[45%] rounded-full bg-indigo-500/80 dark:bg-indigo-400/80" />
              </div>
            </div>
          </div>

          <div className="mt-2.5 pt-2.5 border-t border-indigo-100/80 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
              {isHi ? 'नोट्स · हल · क्विज़ एक जगह' : 'Pin notes · Track progress · Quick resume'}
            </span>
            <span className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors group-hover:bg-indigo-700 dark:bg-indigo-500 dark:text-white dark:group-hover:bg-indigo-400 whitespace-nowrap shrink-0">
              <span>{isHi ? 'सहेजे गए देखें' : 'Go to Saved'}</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </span>
          </div>
        </Link>
      </section>
    );
  }

  // Personalized Continue Reading Banner once the user has saved/bookmarked their own chapter(s)
  const primaryBookmark = bookmarks[0];
  const matchedProgress = progressList.find(
    (p) => p.chapterKey === primaryBookmark.chapterKey,
  );
  const percent = matchedProgress?.percentComplete ?? 0;

  const subtitleParts = [
    primaryBookmark.className || matchedProgress?.className,
    primaryBookmark.subjectName || matchedProgress?.subjectName,
    matchedProgress?.lastModule ? matchedProgress.lastModule.replace('-', ' ') : null,
  ].filter(Boolean);
  const displaySubtitle =
    subtitleParts.length > 0
      ? subtitleParts.join(' · ')
      : isHi
        ? 'आपका सहेजा गया अध्याय'
        : 'Your saved chapter';

  const quickShortcuts =
    bookmarks.length > 1
      ? bookmarks.slice(1, 4).map((bm) => ({
          label: bm.title,
          sub:
            [bm.className, bm.subjectName].filter(Boolean).join(' · ') ||
            (isHi ? 'सहेजा गया' : 'Saved chapter'),
          href: bm.href,
        }))
      : [
          {
            label: isHi ? 'रिवीज़न नोट्स' : 'Revision Notes',
            sub: primaryBookmark.subjectName || (isHi ? 'त्वरित नोट्स' : 'Quick notes'),
            href: buildModuleHrefFromSaved(primaryBookmark.href, 'notes'),
          },
          {
            label: isHi ? 'NCERT हल' : 'NCERT Solutions',
            sub: primaryBookmark.className || (isHi ? 'अभ्यास हल' : 'Step-by-step'),
            href: buildModuleHrefFromSaved(primaryBookmark.href, 'solutions'),
          },
          {
            label: isHi ? 'MCQ क्विज़' : 'MCQ Quizzes',
            sub: isHi ? 'अभ्यास सेट' : 'Practice sets',
            href: buildModuleHrefFromSaved(primaryBookmark.href, 'quiz'),
          },
        ];

  return (
    <section
      aria-label="Continue Reading — Saved Chapter"
      data-nosnippet="true"
      className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900/75 flex flex-col justify-between"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            <PlayCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{isHi ? 'पढ़ना जारी रखें · सहेजा गया' : 'Continue Reading · Saved'}</span>
          </span>
          <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
            {matchedProgress ? `${percent}%` : isHi ? 'सहेजा गया' : 'Pinned'}
          </span>
        </div>

        <h2 className="mt-1 font-display text-[15px] sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
          {primaryBookmark.title}
        </h2>
        <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 truncate">
          {displaySubtitle}
        </p>

        <div
          className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Saved chapter completion progress"
        >
          <div
            className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-300"
            style={{ width: `${Math.max(percent, 10)}%` }}
          />
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5 sm:gap-2">
          {quickShortcuts.map((shortcut) => (
            <Link
              key={`${shortcut.href}-${shortcut.label}`}
              href={shortcut.href}
              className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-2 sm:px-2.5 py-1.5 transition-colors hover:border-indigo-300 hover:bg-indigo-50/50 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-indigo-700 min-w-0"
            >
              <p className="text-[11px] sm:text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {shortcut.label}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {shortcut.sub}
              </p>
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400 font-mono-num">
          <Link
            href={savedHref}
            className="inline-flex items-center gap-1 text-indigo-700 hover:underline dark:text-indigo-300 font-semibold"
          >
            <BookmarkCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>
              {bookmarks.length} {isHi ? 'सहेजे गए' : 'saved'}
            </span>
          </Link>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            {completedCount} {isHi ? 'पूर्ण' : 'done'}
          </span>
          {avgAccuracy !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span>{avgAccuracy}% avg</span>
            </>
          )}
        </div>

        <Link
          href={primaryBookmark.href}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-white dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
        >
          <span>{isHi ? 'जारी रखें' : 'Resume'}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
