'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Cloud,
  LogIn,
  Trophy,
} from 'lucide-react';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import type { MediumId } from '@/lib/types/curriculum';

export function StudyProgressHub({ medium }: { medium: MediumId }) {
  const {
    user,
    signingIn,
    authError,
    signInWithGoogle,
    progressList,
    bookmarks,
    quizAttempts,
  } = useStudyApp();
  const isHi = medium === 'hi';

  const completedChapters = progressList.filter((p) => p.completed).length;
  const avgScore =
    quizAttempts.length > 0
      ? Math.round(
          quizAttempts.reduce((acc, q) => acc + q.accuracyPercent, 0) / quizAttempts.length,
        )
      : 0;

  return (
    <div className="space-y-8">
      {/* Cloud Sync Account Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
              <Cloud className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                {user
                  ? `Synced with Firebase (${user.displayName || user.email})`
                  : isHi
                    ? 'अपनी प्रगति क्लाउड में सहेजें'
                    : 'Sync Study Progress Across Devices'}
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                {user
                  ? 'Your completed chapters, saved bookmarks, and MCQ quiz scores are backed up to Firestore.'
                  : 'Your progress is currently saved offline in this browser. Sign in with Google to persist across devices via Firebase.'}
              </p>
              {authError && (
                <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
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
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>{signingIn ? 'Connecting...' : 'Sign in with Google'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Summary KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Chapters Studied
          </p>
          <p className="mt-2 font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
            {progressList.length}{' '}
            <span className="text-xs font-normal text-emerald-700 dark:text-emerald-400">
              ({completedChapters} completed)
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Saved Bookmarks
          </p>
          <p className="mt-2 font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
            {bookmarks.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Quiz Accuracy Average
          </p>
          <p className="mt-2 font-mono-num text-2xl font-bold text-slate-900 dark:text-white">
            {quizAttempts.length > 0 ? `${avgScore}%` : '—'}{' '}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              ({quizAttempts.length} attempts)
            </span>
          </p>
        </div>
      </section>

      {/* Reading History & Bookmarks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>Recent Chapters</span>
          </h2>
          {progressList.length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-slate-200 p-6 text-center dark:border-slate-800">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                No chapters opened yet. Start reading any NCERT chapter to track progress here.
              </p>
              <Link
                href={`/${medium}`}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
              >
                Browse Published NCERT Chapters
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {progressList.map((item) => (
                <li key={item.chapterKey} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    href={`/${item.medium}/${item.classSlug}/${item.subjectSlug}/${item.chapterSlug}/${item.lastModule}`}
                    className="flex items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 truncate">
                        {item.chapterTitle}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 capitalize">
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

        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <span>Saved Bookmarks</span>
          </h2>
          {bookmarks.length === 0 ? (
            <div className="mt-4 rounded-lg border border-dashed border-slate-200 p-6 text-center dark:border-slate-800">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Save important chapters while studying to access them rapidly during revision.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {bookmarks.map((bm) => (
                <li key={bm.id} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    href={bm.href}
                    className="flex items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 truncate">
                        {bm.title}
                      </p>
                      {bm.className && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {bm.className} · {bm.subjectName}
                        </p>
                      )}
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Quiz History Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>Recent MCQ Quiz Attempts</span>
        </h2>
        {quizAttempts.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
            No quizzes completed yet. Complete any Foundation, Board, or Competitive quiz to log mastery metrics.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-4 font-semibold">Chapter</th>
                  <th className="py-2 px-3 font-semibold">Tier</th>
                  <th className="py-2 px-3 font-semibold text-right">Score</th>
                  <th className="py-2 pl-3 font-semibold text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {quizAttempts.map((att) => (
                  <tr key={att.id}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100">
                      {att.chapterTitle}
                    </td>
                    <td className="py-2.5 px-3 capitalize text-slate-600 dark:text-slate-300">
                      {att.tier}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-slate-700 dark:text-slate-200">
                      {att.score}/{att.total}
                    </td>
                    <td className="py-2.5 pl-3 text-right font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                      {att.accuracyPercent}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
