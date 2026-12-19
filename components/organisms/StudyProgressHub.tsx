'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Cloud,
  LogIn,
  Smartphone,
  Trophy,
} from 'lucide-react';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import { usePWAInstall } from '@/components/providers/PWAInstallProvider';
import { PWAInstallButton } from '@/components/molecules/PWAInstallButton';
import { buildChapterUrl, buildHomeUrl } from '@/lib/i18n/languages';
import { formatHumanDuration } from '@/lib/quiz/analytics';
import type { MediumId } from '@/lib/types/curriculum';

export function StudyProgressHub({ medium }: { medium: MediumId }) {
  const {
    user,
    authReady,
    userDataLoaded,
    signingIn,
    authError,
    signInWithGoogle,
    progressList,
    bookmarks,
    quizAttempts,
  } = useStudyApp();
  const { state: pwaState } = usePWAInstall();
  const isHi = medium === 'hi';

  const completedChapters = progressList.filter((p) => p.completed).length;
  const avgScore =
    quizAttempts.length > 0
      ? Math.round(
          quizAttempts.reduce((acc, q) => acc + q.accuracyPercent, 0) / quizAttempts.length,
        )
      : 0;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Cloud Sync Account Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 sm:gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 to-indigo-700 text-white shadow-xs dark:from-indigo-500 dark:to-indigo-700">
              <Cloud className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                {user
                  ? `Synced with Firebase (${user.displayName || user.email})`
                  : isHi
                    ? 'अपनी प्रगति क्लाउड में सहेजें'
                    : 'Sync Study Progress Across Devices'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                {user
                  ? 'Completed chapters, bookmarks, streaks, and quiz scores stay synced across your devices.'
                  : 'Sign in with Google to record and sync your chapters, bookmarks, streaks, and quiz scores across devices.'}
              </p>
              {authError && (
                <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {authError}
                </p>
              )}
            </div>
          </div>

          {!user && (
            <button
              type="button"
              onClick={signInWithGoogle}
              disabled={signingIn}
              className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{signingIn ? 'Connecting...' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Contextual App Installation / Open-in-App Card (hidden automatically inside standalone PWA) */}
      {pwaState.status !== 'HIDDEN' && (
        <section className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 sm:gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white shadow-xs dark:bg-teal-600">
                <Smartphone className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                  {pwaState.status === 'OPEN_APP'
                    ? isHi
                      ? 'NCERT/CBSE ऐप आपके डिवाइस पर इंस्टॉल है'
                      : 'NCERT/CBSE Is Installed on This Device'
                    : isHi
                      ? 'होम स्क्रीन पर NCERT/CBSE ऐप इंस्टॉल करें'
                      : 'Install NCERT/CBSE on Your Home Screen'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {pwaState.status === 'OPEN_APP'
                    ? isHi
                      ? 'पूर्ण-स्क्रीन और तेज़ अध्ययन के लिए सीधे इंस्टॉल किए गए ऐप में स्विच करें।'
                      : 'Switch directly to the installed app for a distraction-free, full-screen study workspace.'
                    : pwaState.env.isApple
                      ? isHi
                        ? 'Safari Share मेनू से 5 सेकंड में होम स्क्रीन पर जोड़ें।'
                        : 'Add directly to your Home Screen or Mac Dock in seconds via Safari Share.'
                      : isHi
                        ? 'एक टैप में इंस्टॉल करें — विज़िट किए गए अध्याय ऑफ़लाइन भी खुलेंगे।'
                        : 'One-tap install with instant launch and offline access to visited chapters.'}
                </p>
              </div>
            </div>

            <PWAInstallButton medium={medium} />
          </div>
        </section>
      )}

      {/* Summary KPIs & Synced History (authenticated users only) */}
      {authReady && user && userDataLoaded && (
        <>
      <section className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-2.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            Chapters
          </p>
          <p className="mt-1 font-mono-num text-lg sm:text-2xl font-bold text-slate-900 dark:text-white leading-none">
            {progressList.length}{' '}
            <span className="hidden sm:inline text-xs font-normal text-emerald-700 dark:text-emerald-400">
              ({completedChapters} done)
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-2.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            Bookmarks
          </p>
          <p className="mt-1 font-mono-num text-lg sm:text-2xl font-bold text-slate-900 dark:text-white leading-none">
            {bookmarks.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-2.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            Quiz Avg
          </p>
          <p className="mt-1 font-mono-num text-lg sm:text-2xl font-bold text-slate-900 dark:text-white leading-none">
            {quizAttempts.length > 0 ? `${avgScore}%` : '—'}{' '}
            <span className="hidden sm:inline text-xs font-normal text-slate-500 dark:text-slate-400">
              ({quizAttempts.length})
            </span>
          </p>
        </div>
      </section>

      {/* Reading History & Bookmarks */}
      <div className="grid grid-cols-1 gap-3.5 sm:gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Recent Chapters</span>
          </h2>
          {progressList.length === 0 ? (
            <div className="mt-3 rounded-lg border border-dashed border-slate-200 p-4 text-center dark:border-slate-800">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                No chapters opened yet. Start reading any NCERT chapter to track progress here.
              </p>
              <Link
                href={buildHomeUrl(medium)}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
              >
                Browse Published Chapters
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {progressList.map((item) => (
                <li key={item.chapterKey} className="py-2 first:pt-0 last:pb-0">
                  <Link
                    href={buildChapterUrl(
                      item.classSlug,
                      item.subjectSlug,
                      item.chapterSlug,
                      item.lastModule,
                      item.medium,
                    )}
                    className="flex items-center justify-between gap-2.5 group"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 truncate">
                        {item.chapterTitle}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize truncate">
                        {item.className} · {item.subjectName} · {item.lastModule.replace('-', ' ')}
                      </p>
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-indigo-700 dark:text-indigo-300 shrink-0">
                      {item.percentComplete}%
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Bookmark className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <span>Saved Bookmarks</span>
          </h2>
          {bookmarks.length === 0 ? (
            <div className="mt-3 rounded-lg border border-dashed border-slate-200 p-4 text-center dark:border-slate-800">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Save important chapters while studying for quick revision.
              </p>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {bookmarks.map((bm) => (
                <li key={bm.id} className="py-2 first:pt-0 last:pb-0">
                  <Link
                    href={bm.href}
                    className="flex items-center justify-between gap-2.5 group"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 truncate">
                        {bm.title}
                      </p>
                      {bm.className && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {bm.className} · {bm.subjectName}
                        </p>
                      )}
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Quiz History Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
          <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>Recent MCQ Quiz Attempts</span>
        </h2>
        {quizAttempts.length === 0 ? (
          <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            No quizzes completed yet. Complete any quiz to log mastery metrics.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                  <th className="py-1.5 pr-3 font-semibold">Quiz / Chapter</th>
                  <th className="py-1.5 px-2 font-semibold">Tier</th>
                  <th className="py-1.5 px-2 font-semibold text-right">Time</th>
                  <th className="py-1.5 px-2 font-semibold text-right">Score</th>
                  <th className="py-1.5 pl-2 font-semibold text-right">Acc.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {quizAttempts.map((att) => (
                  <tr key={att.id}>
                    <td className="py-2 pr-3 font-medium text-slate-900 dark:text-slate-100">
                      <span className="block">{att.quizTitle || att.chapterTitle}</span>
                      {att.quizTitle && att.chapterTitle && att.quizTitle !== att.chapterTitle && (
                        <span className="block text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          {att.chapterTitle}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2 capitalize text-slate-600 dark:text-slate-300">
                      {att.tier}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-num text-slate-600 dark:text-slate-300">
                      {typeof att.durationSeconds === 'number'
                        ? formatHumanDuration(att.durationSeconds)
                        : '—'}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-num text-slate-700 dark:text-slate-200">
                      {att.score}/{att.total}
                    </td>
                    <td className="py-2 pl-2 text-right font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                      {att.accuracyPercent}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
}
