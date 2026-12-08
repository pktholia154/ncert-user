'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Bookmark, CheckCircle2, PlayCircle } from 'lucide-react';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import type { ChapterSummaryDTO, MediumId } from '@/lib/types/curriculum';

interface ContinueReadingCardProps {
  medium: MediumId;
  featuredChapter?: ChapterSummaryDTO | null;
}

export function ContinueReadingCard({
  medium,
  featuredChapter = null,
}: ContinueReadingCardProps) {
  const { latestReading, progressList, bookmarks, quizAttempts } = useStudyApp();
  const isHi = medium === 'hi';

  const completedCount = progressList.filter((p) => p.completed).length;
  const avgAccuracy =
    quizAttempts.length > 0
      ? Math.round(
          quizAttempts.reduce((acc, item) => acc + item.accuracyPercent, 0) /
            quizAttempts.length,
        )
      : null;

  const featuredBaseHref = featuredChapter
    ? `/${featuredChapter.medium}/${featuredChapter.classSlug}/${featuredChapter.subjectSlug}/${featuredChapter.chapterSlug}`
    : `/en`;

  const targetHref = latestReading
    ? `/${latestReading.medium}/${latestReading.classSlug}/${latestReading.subjectSlug}/${latestReading.chapterSlug}/${latestReading.lastModule}`
    : featuredChapter
      ? `${featuredBaseHref}/overview`
      : '/en';

  const displayTitle = latestReading
    ? latestReading.chapterTitle
    : featuredChapter
      ? `Ch ${featuredChapter.number}: ${featuredChapter.title}`
      : isHi
        ? 'अंग्रेज़ी माध्यम पुस्तकालय देखें'
        : 'Browse Published Chapters';

  const displaySubtitle = latestReading
    ? `${latestReading.className} · ${latestReading.subjectName} · ${latestReading.lastModule.replace('-', ' ')}`
    : featuredChapter
      ? `${featuredChapter.className} · ${featuredChapter.subjectName} (${featuredChapter.bookTitle})`
      : isHi
        ? 'इस माध्यम में अभी कोई प्रकाशित अध्याय नहीं है'
        : 'Select a published NCERT class below to start studying';

  const percent = latestReading ? latestReading.percentComplete : 0;

  const quickShortcuts =
    progressList.length > 1
      ? progressList.slice(1, 4).map((item) => ({
          label: item.chapterTitle,
          sub: `${item.className} · ${item.lastModule.replace('-', ' ')}`,
          href: `/${item.medium}/${item.classSlug}/${item.subjectSlug}/${item.chapterSlug}/${item.lastModule}`,
        }))
      : featuredChapter
        ? [
            {
              label: isHi ? 'रिवीज़न नोट्स' : 'Revision Notes',
              sub: `${featuredChapter.className} · ${featuredChapter.subjectName}`,
              href: `${featuredBaseHref}/notes`,
            },
            {
              label: isHi ? 'NCERT हल' : 'NCERT Solutions',
              sub: `${featuredChapter.bookTitle} Ch ${featuredChapter.number}`,
              href: `${featuredBaseHref}/solutions`,
            },
            {
              label: isHi
                ? 'MCQ क्विज़'
                : featuredChapter.quizCount > 0
                  ? `${featuredChapter.quizCount} MCQ Quizzes`
                  : 'MCQ Quizzes',
              sub: 'Easy · Moderate · HOTS',
              href: `${featuredBaseHref}/quiz`,
            },
          ]
        : [
            {
              label: 'English Medium Hub',
              sub: 'View live published classes',
              href: '/en',
            },
          ];

  return (
    <section
      aria-label="Continue Reading"
      data-nosnippet="true"
      className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/75 flex flex-col justify-between"
    >
      <div>
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            <PlayCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {latestReading
              ? isHi
                ? 'पढ़ना जारी रखें'
                : 'Continue Reading'
              : isHi
                ? 'अध्ययन शुरू करें'
                : 'Start Studying'}
          </span>
          <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
            {latestReading ? `${percent}% complete` : 'Ready'}
          </span>
        </div>

        <h2 className="mt-2 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          {displayTitle}
        </h2>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
          {displaySubtitle}
        </p>

        <div
          className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Chapter completion progress"
        >
          <div
            className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-300"
            style={{ width: `${Math.max(latestReading ? percent : 8, 8)}%` }}
          />
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
          {quickShortcuts.map((shortcut) => (
            <Link
              key={shortcut.href}
              href={shortcut.href}
              className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 transition-colors hover:border-indigo-300 hover:bg-indigo-50/50 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-indigo-700"
            >
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {shortcut.label}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {shortcut.sub}
              </p>
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 font-mono-num">
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            {completedCount} done
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Bookmark className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {bookmarks.length} saved
          </span>
          {avgAccuracy !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span>{avgAccuracy}% quiz avg</span>
            </>
          )}
        </div>

        <Link
          href={targetHref}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
        >
          <span>{latestReading ? (isHi ? 'जारी रखें' : 'Resume') : isHi ? 'अध्याय खोलें' : 'Open Chapter'}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
