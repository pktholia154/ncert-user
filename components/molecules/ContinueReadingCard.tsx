'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Cloud,
  Flame,
  LogIn,
  PlayCircle,
} from 'lucide-react';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import {
  buildChapterUrl,
  buildExploreUrl,
  buildProfileUrl,
  buildSavedUrl,
} from '@/lib/i18n/languages';
import type { MediumId } from '@/lib/types/curriculum';

interface ContinueReadingCardProps {
  medium: MediumId;
}

function buildModuleHrefFromSaved(baseHref: string, targetModule: string): string {
  const clean = baseHref.replace(/\/+$/, '');
  if (/\/(overview|notes|solutions|important-questions|quiz)$/.test(clean)) {
    return clean.replace(
      /\/(overview|notes|solutions|important-questions|quiz)$/,
      `/${targetModule}`,
    );
  }
  return clean;
}

export function ContinueReadingCard({ medium }: ContinueReadingCardProps) {
  const {
    user,
    authReady,
    userDataLoaded,
    signingIn,
    signInWithGoogle,
    progressList,
    latestReading,
    bookmarks,
    quizAttempts,
    userAnalytics,
  } = useStudyApp();
  const isHi = medium === 'hi';
  const savedHref = buildSavedUrl(medium);
  const exploreHref = buildExploreUrl(medium);
  const profileHref = buildProfileUrl(medium);

  // Signed-out visitor: honest cloud-sync invitation with zero demo metrics or sample chapters
  if (!authReady || !user) {
    return (
      <section
        aria-label={isHi ? 'अपनी अध्ययन प्रगति सिंक करें' : 'Sign in to sync study progress'}
        data-nosnippet="true"
        className="flex"
      >
        <div className="flex flex-1 flex-col justify-between rounded-xl border border-indigo-200/90 bg-gradient-to-br from-indigo-50/75 via-white to-slate-50/70 p-3.5 sm:p-4 dark:border-indigo-500/35 dark:from-indigo-950/45 dark:via-slate-900/90 dark:to-slate-900">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                <Cloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{isHi ? 'व्यक्तिगत अध्ययन सिंक' : 'Personal Study Sync'}</span>
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {isHi ? 'सभी डिवाइस पर' : 'Cross-device'}
              </span>
            </div>

            <h2 className="mt-1.5 font-display text-[16px] sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              {isHi
                ? 'अध्याय सहेजें और अपनी प्रगति ट्रैक करें'
                : 'Save Chapters & Track Your Progress'}
            </h2>

            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {isHi
                ? 'Google से साइन इन करें ताकि बुकमार्क, दैनिक स्ट्रीक, पढ़े गए अध्याय और MCQ क्विज़ स्कोर आपके हर डिवाइस पर सुरक्षित सिंक रहें।'
                : 'Sign in with Google to bookmark chapters, continue reading where you left off, and sync streaks and MCQ quiz analytics across devices.'}
            </p>
          </div>

          <div className="mt-3 pt-2.5 border-t border-indigo-100/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <Link
              href={exploreHref}
              className="inline-flex min-h-[34px] items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
            >
              <span>{isHi ? 'अध्याय एक्सप्लोर करें' : 'Explore Chapters'}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={signingIn}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {signingIn
                  ? isHi
                    ? 'कनेक्ट हो रहा है...'
                    : 'Signing in...'
                  : isHi
                    ? 'Google से साइन इन करें'
                    : 'Sign in with Google'}
              </span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Signed-in user waiting for initial Firestore hydration
  if (!userDataLoaded) {
    return (
      <section
        aria-label="Loading your synced study progress"
        data-nosnippet="true"
        className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/75 flex flex-col justify-between"
      >
        <div className="space-y-2.5 animate-pulse">
          <div className="h-3.5 w-36 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-5 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-3 w-1/2 rounded bg-slate-100 dark:bg-slate-800/80" />
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800" />
        </div>
        <div className="mt-4 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="h-3 w-32 rounded bg-slate-100 dark:bg-slate-800 animate-pulse" />
          <div className="h-8 w-24 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
        </div>
      </section>
    );
  }

  const completedCount = progressList.filter((p) => p.completed).length;
  const avgAccuracy =
    quizAttempts.length > 0
      ? Math.round(
          quizAttempts.reduce((acc, item) => acc + item.accuracyPercent, 0) /
            quizAttempts.length,
        )
      : null;

  const primaryBookmark = bookmarks[0] ?? null;

  // Signed-in user with no saved chapters AND no reading activity yet
  if (!primaryBookmark && !latestReading) {
    return (
      <section
        aria-label="Start your study workspace"
        data-nosnippet="true"
        className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/75 flex flex-col justify-between"
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Cloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{isHi ? 'क्लाउड सिंक सक्रिय' : 'Cloud Sync Active'}</span>
            </span>
            <Link
              href={profileHref}
              className="text-[11px] font-medium text-indigo-700 hover:underline dark:text-indigo-300"
            >
              {isHi ? 'प्रोफ़ाइल देखें' : 'View Profile'}
            </Link>
          </div>

          <h2 className="mt-1.5 font-display text-[15px] sm:text-base font-semibold text-slate-900 dark:text-white">
            {isHi ? 'अपना पहला अध्याय शुरू करें' : 'Start Your First Chapter'}
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {isHi
              ? 'कोई भी अध्याय खोलें या सहेजें — आपकी वास्तविक प्रगति, स्ट्रीक और क्विज़ स्कोर यहाँ स्वतः दिखाई देंगे।'
              : 'Open or bookmark any chapter below. Your real reading progress, streak, and quiz scores will sync here automatically.'}
          </p>
        </div>

        <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
            <Bookmark className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>
              {bookmarks.length} {isHi ? 'सहेजे गए' : 'saved'} · {completedCount}{' '}
              {isHi ? 'पूर्ण' : 'done'}
            </span>
          </span>

          <Link
            href={exploreHref}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
          >
            <span>{isHi ? 'अध्याय चुनें' : 'Browse Chapters'}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </section>
    );
  }

  // Personalized Continue Reading Banner using real synced bookmark or latest reading progress
  const activeTitle = primaryBookmark ? primaryBookmark.title : latestReading!.chapterTitle;
  const activeHref = primaryBookmark
    ? primaryBookmark.href
    : buildChapterUrl(
        latestReading!.classSlug,
        latestReading!.subjectSlug,
        latestReading!.chapterSlug,
        latestReading!.lastModule,
        latestReading!.medium,
      );
  const matchedProgress = primaryBookmark
    ? progressList.find((p) => p.chapterKey === primaryBookmark.chapterKey)
    : latestReading;
  const percent = matchedProgress?.percentComplete ?? 0;

  const subtitleParts = [
    primaryBookmark?.className || matchedProgress?.className,
    primaryBookmark?.subjectName || matchedProgress?.subjectName,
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
            sub:
              primaryBookmark?.subjectName ||
              matchedProgress?.subjectName ||
              (isHi ? 'त्वरित नोट्स' : 'Quick notes'),
            href: buildModuleHrefFromSaved(activeHref, 'notes'),
          },
          {
            label: isHi ? 'NCERT हल' : 'NCERT Solutions',
            sub:
              primaryBookmark?.className ||
              matchedProgress?.className ||
              (isHi ? 'अभ्यास हल' : 'Step-by-step'),
            href: buildModuleHrefFromSaved(activeHref, 'solutions'),
          },
          {
            label: isHi ? 'MCQ क्विज़' : 'MCQ Quizzes',
            sub: isHi ? 'अभ्यास सेट' : 'Practice sets',
            href: buildModuleHrefFromSaved(activeHref, 'quiz'),
          },
        ];

  return (
    <section
      aria-label="Continue Reading — Synced Progress"
      data-nosnippet="true"
      className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900/75 flex flex-col justify-between"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            <PlayCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {primaryBookmark
                ? isHi
                  ? 'पढ़ना जारी रखें · सहेजा गया'
                  : 'Continue Reading · Saved'
                : isHi
                  ? 'पढ़ना जारी रखें · हाल में'
                  : 'Continue Reading · Recent'}
            </span>
          </span>
          <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
            {matchedProgress ? `${percent}%` : isHi ? 'सहेजा गया' : 'Saved'}
          </span>
        </div>

        <h2 className="mt-1 font-display text-[15px] sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
          {activeTitle}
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
          aria-label="Chapter completion progress"
        >
          <div
            className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-300"
            style={{ width: `${percent}%` }}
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
            <CheckCircle2
              className="h-3 w-3 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            {completedCount} {isHi ? 'पूर्ण' : 'done'}
          </span>
          {userAnalytics.currentStreak > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-0.5 text-amber-700 dark:text-amber-400 font-semibold">
                <Flame className="h-3 w-3" aria-hidden="true" />
                {userAnalytics.currentStreak}d
              </span>
            </>
          )}
          {avgAccuracy !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span>{avgAccuracy}% avg</span>
            </>
          )}
        </div>

        <Link
          href={activeHref}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
        >
          <span>{isHi ? 'जारी रखें' : 'Resume'}</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
