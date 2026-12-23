'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  Cloud,
  Flame,
  LogIn,
  LogOut,
  PlayCircle,
  RefreshCw,
  Smartphone,
  Target,
  Trophy,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import { usePWAInstall } from '@/components/providers/PWAInstallProvider';
import { InitialsAvatar } from '@/components/atoms/GeneratedEmblem';
import { PWAInstallButton } from '@/components/molecules/PWAInstallButton';
import { IndexNowAutomationCard } from '@/components/organisms/IndexNowAutomationCard';
import { formatHumanDuration } from '@/lib/quiz/analytics';
import {
  buildChapterUrl,
  buildExploreUrl,
  buildSavedUrl,
} from '@/lib/i18n/languages';
import {
  computeStreakSummary,
  computeStudentRank,
  computeSubjectProgress,
} from '@/lib/study/analytics';
import type { ChapterSummaryDTO, MediumId } from '@/lib/types/curriculum';

interface StudentProfileDashboardProps {
  medium: MediumId;
  catalogChapters: ChapterSummaryDTO[];
  classOptions: Array<{ slug: string; name: string }>;
}

const DAILY_TARGET_CHOICES = [1, 2, 3, 5] as const;

export function StudentProfileDashboard({
  medium,
  catalogChapters,
  classOptions,
}: StudentProfileDashboardProps) {
  const isHi = medium === 'hi';
  const {
    theme,
    user,
    authReady,
    userDataLoaded,
    signingIn,
    authError,
    signInWithGoogle,
    signOutUser,
    progressList,
    latestReading,
    bookmarks,
    bookmarkPriorities,
    studyGoal,
    updateStudyGoal,
    activityDates,
    userAnalytics,
    quizAttempts,
  } = useStudyApp();
  const { state: pwaState } = usePWAInstall();

  const completedChapters = useMemo(
    () => progressList.filter((p) => p.completed).length,
    [progressList],
  );

  const highPrioritySavedCount = useMemo(
    () =>
      bookmarks.filter((b) => (bookmarkPriorities[b.chapterKey] ?? 'normal') === 'high').length,
    [bookmarks, bookmarkPriorities],
  );

  const quizStats = useMemo(() => {
    if (quizAttempts.length === 0) {
      return { avgAccuracy: 0, totalMcqs: 0, bestAccuracy: 0 };
    }
    const totalAcc = quizAttempts.reduce((acc, q) => acc + q.accuracyPercent, 0);
    const totalMcqs = quizAttempts.reduce((acc, q) => acc + q.total, 0);
    const bestAccuracy = Math.max(...quizAttempts.map((q) => q.accuracyPercent));
    return {
      avgAccuracy: Math.round(totalAcc / quizAttempts.length),
      totalMcqs,
      bestAccuracy,
    };
  }, [quizAttempts]);

  const [clientNow, setClientNow] = useState<Date | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setClientNow(new Date());
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const streak = useMemo(
    () =>
      computeStreakSummary(
        progressList,
        quizAttempts,
        bookmarks,
        activityDates,
        clientNow,
        {
          longestStreak: userAnalytics.longestStreak,
          todayDate: userAnalytics.todayDate,
          todayActionsCount: userAnalytics.todayActionsCount,
        },
      ),
    [
      progressList,
      quizAttempts,
      bookmarks,
      activityDates,
      clientNow,
      userAnalytics.longestStreak,
      userAnalytics.todayDate,
      userAnalytics.todayActionsCount,
    ],
  );

  const rank = useMemo(
    () => computeStudentRank(progressList, quizAttempts, streak.currentStreak),
    [progressList, quizAttempts, streak.currentStreak],
  );

  const subjectStats = useMemo(
    () =>
      computeSubjectProgress(
        catalogChapters,
        progressList,
        bookmarks,
        quizAttempts,
        studyGoal.focusClassSlug,
      ),
    [catalogChapters, progressList, bookmarks, quizAttempts, studyGoal.focusClassSlug],
  );

  const scopedTotalChapters = useMemo(
    () => subjectStats.reduce((sum, s) => sum + s.totalPublished, 0),
    [subjectStats],
  );

  const scopedCompletedChapters = useMemo(
    () => subjectStats.reduce((sum, s) => sum + s.completedCount, 0),
    [subjectStats],
  );

  const syllabusCoveragePct =
    scopedTotalChapters > 0
      ? Math.round((scopedCompletedChapters / scopedTotalChapters) * 100)
      : 0;

  const dailyGoalPct = Math.min(
    100,
    Math.round((streak.todayActionsCount / Math.max(1, studyGoal.dailyTarget)) * 100),
  );
  const remainingToday = Math.max(0, studyGoal.dailyTarget - streak.todayActionsCount);
  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringStrokeOffset = ringCircumference - (dailyGoalPct / 100) * ringCircumference;

  const quizChartData = useMemo(() => {
    return [...quizAttempts]
      .slice(0, 8)
      .reverse()
      .map((att, idx) => ({
        name: `Q${idx + 1}`,
        label: att.quizTitle || att.chapterTitle,
        accuracy: att.accuracyPercent,
        score: `${att.score}/${att.total}`,
        tier: att.tier,
      }));
  }, [quizAttempts]);

  const resumeHref = latestReading
    ? buildChapterUrl(
        latestReading.classSlug,
        latestReading.subjectSlug,
        latestReading.chapterSlug,
        latestReading.lastModule,
        latestReading.medium,
      )
    : buildExploreUrl(medium);

  const displayName = user?.displayName || (isHi ? 'विद्यार्थी' : 'Learner');
  const isDark = theme === 'dark';
  const isAdminAccount =
    Boolean(user?.emailVerified) &&
    (user?.email || '').toLowerCase() === 'pardeep1984@gmail.com';
  const [refreshingCache, setRefreshingCache] = useState(false);
  const [cacheRefreshedMsg, setCacheRefreshedMsg] = useState<string | null>(null);

  const handleRefreshPublishedCache = async () => {
    if (!user || refreshingCache) return;
    setRefreshingCache(true);
    setCacheRefreshedMsg(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/revalidate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        try {
          window.localStorage.removeItem('ncert_catalog_manifest_v1');
        } catch {
          // Ignore storage errors
        }
        setCacheRefreshedMsg('Refreshed');
      } else {
        setCacheRefreshedMsg('Failed');
      }
    } catch {
      setCacheRefreshedMsg('Failed');
    } finally {
      setRefreshingCache(false);
    }
  };

  if (!authReady || (user && !userDataLoaded)) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading profile">
        <div className="h-20 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/75 animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="space-y-4">
        <section
          aria-label={isHi ? 'साइन इन करें' : 'Sign in to view your study dashboard'}
          className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900/75"
        >
          <div className="mx-auto max-w-lg text-center">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
              {isHi ? 'अपनी प्रगति सिंक करें' : 'Your Study Dashboard'}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {isHi
                ? 'स्ट्रीक · अध्याय · क्विज़ स्कोर · क्लाउड सिंक'
                : 'Streaks · Chapters · Quiz Accuracy · Cloud Sync'}
            </p>

            {authError && (
              <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {authError}
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={signingIn}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>
                  {signingIn
                    ? isHi
                      ? 'साइन इन हो रहा है...'
                      : 'Signing in...'
                    : isHi
                      ? 'Google से साइन इन करें'
                      : 'Sign in with Google'}
                </span>
              </button>

              <Link
                href={buildExploreUrl(medium)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <span>{isHi ? 'एक्सप्लोर' : 'Explore'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        {pwaState.status !== 'HIDDEN' && (
          <section className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/70 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Smartphone className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
              <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                {pwaState.status === 'OPEN_APP'
                  ? isHi
                    ? 'NCERT/CBSE ऐप इंस्टॉल है'
                    : 'NCERT/CBSE App Installed'
                  : isHi
                    ? 'होम स्क्रीन पर ऐप इंस्टॉल करें'
                    : 'Install NCERT/CBSE App'}
              </span>
            </div>
            <PWAInstallButton medium={medium} />
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Identity & Controls Bar */}
      <section
        aria-label="Learner summary"
        className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/75"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <InitialsAvatar name={displayName} size="md" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  {displayName}
                </h2>
                <span className="font-mono-num text-xs font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                  Lv.{rank.level} · {isHi ? rank.titleHi : rank.title}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="truncate">{user.email || 'Google'}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap">
                  <Cloud className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{isHi ? 'सिंक' : 'Synced'}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {classOptions.length > 0 && (
              <label className="inline-flex items-center">
                <span className="sr-only">Focus class</span>
                <select
                  value={studyGoal.focusClassSlug}
                  onChange={(e) => updateStudyGoal({ focusClassSlug: e.target.value })}
                  aria-label="Focus class"
                  className="min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  <option value="all">{isHi ? 'सभी कक्षाएँ' : 'All Classes'}</option>
                  {classOptions.map((cls) => (
                    <option key={cls.slug} value={cls.slug}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {isAdminAccount && (
              <button
                type="button"
                onClick={handleRefreshPublishedCache}
                disabled={refreshingCache}
                title="Refresh catalog cache"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshingCache ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{refreshingCache ? '...' : cacheRefreshedMsg || 'Refresh Cache'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={signOutUser}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isHi ? 'साइन आउट' : 'Sign out'}</span>
            </button>
          </div>
        </div>

        {/* Clean XP Milestone Progress Line */}
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {rank.points} pts
            </span>
            <span>
              {rank.progressPercent < 100
                ? `${rank.nextLevelPoints} pts · ${isHi ? rank.nextTitleHi : rank.nextTitle}`
                : isHi
                  ? 'उच्चतम स्तर'
                  : 'Max Level'}
            </span>
          </div>
          <div
            className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
            role="progressbar"
            aria-valuenow={rank.progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Level progress"
          >
            <div
              className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-300"
              style={{ width: `${rank.progressPercent}%` }}
            />
          </div>
        </div>

        {authError && (
          <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">{authError}</p>
        )}
      </section>

      {isAdminAccount && <IndexNowAutomationCard user={user} />}

      {/* 4 Prominent Hero KPI Tiles — Numbers First */}
      <section aria-label="Key metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isHi ? 'स्ट्रीक' : 'Streak'}
            </span>
            <Flame className="h-4 w-4 text-amber-500 shrink-0" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono-num text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-none">
            {streak.currentStreak}
            <span className="ml-1 text-sm font-sans font-medium text-slate-400 dark:text-slate-500">
              {isHi ? 'दिन' : streak.currentStreak === 1 ? 'day' : 'days'}
            </span>
          </p>
          <p className="mt-2.5 text-xs font-mono-num text-slate-500 dark:text-slate-400">
            Best {streak.longestStreak}d · {streak.activeDaysThisWeek}/7 wk
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isHi ? 'अध्याय' : 'Chapters'}
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono-num text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-none">
            {completedChapters}
            <span className="text-lg font-medium text-slate-400 dark:text-slate-500">
              /{scopedTotalChapters || progressList.length}
            </span>
          </p>
          <p className="mt-2.5 text-xs font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
            {syllabusCoveragePct}% {isHi ? 'पूर्ण' : 'complete'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isHi ? 'क्विज़ सटीकता' : 'Accuracy'}
            </span>
            <Trophy className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono-num text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-none">
            {quizAttempts.length > 0 ? `${quizStats.avgAccuracy}%` : '—'}
          </p>
          <p className="mt-2.5 text-xs font-mono-num text-slate-500 dark:text-slate-400">
            {quizAttempts.length > 0
              ? `${quizAttempts.length} quizzes · ${quizStats.totalMcqs} Qs`
              : isHi
                ? '0 क्विज़'
                : '0 quizzes'}
          </p>
        </div>

        <Link
          href={buildSavedUrl(medium)}
          className="group rounded-xl border border-slate-200 bg-white p-4 sm:p-5 transition-colors hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900/75 dark:hover:border-indigo-600"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
              {isHi ? 'सहेजे गए' : 'Saved'}
            </span>
            <Bookmark className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono-num text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-none">
            {bookmarks.length}
          </p>
          <p className="mt-2.5 text-xs font-mono-num text-slate-500 dark:text-slate-400 group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
            {highPrioritySavedCount} {isHi ? 'ज़रूरी' : 'urgent'} →
          </p>
        </Link>
      </section>

      {/* Momentum Row: 7-Day Streak + Today's Goal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-stretch">
        {/* 7-Day Consistency */}
        <section
          aria-labelledby="weekly-streak-heading"
          className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75 flex flex-col justify-between"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2
              id="weekly-streak-heading"
              className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white"
            >
              {isHi ? '7-दिन स्ट्रीक' : '7-Day Streak'}
            </h2>
            <span className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400">
              {streak.activeDaysThisWeek}/7
            </span>
          </div>

          <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2.5">
            {streak.last7Days.map((day) => (
              <div
                key={day.dateKey}
                className={`flex flex-col items-center justify-center rounded-xl border py-3 px-1 text-center transition-colors ${
                  day.active
                    ? 'border-emerald-200 bg-emerald-50/80 dark:border-emerald-800/80 dark:bg-emerald-950/40'
                    : day.isToday
                      ? 'border-indigo-300 bg-indigo-50/45 dark:border-indigo-700 dark:bg-indigo-950/30'
                      : 'border-slate-200/80 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/40'
                }`}
              >
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {day.dayShort}
                </span>
                <div
                  className={`mt-2 flex h-8 w-8 items-center justify-center rounded-full font-mono-num text-xs font-bold ${
                    day.active
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                      : day.isToday
                        ? 'border-2 border-indigo-500 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
                        : 'text-slate-400 dark:text-slate-600'
                  }`}
                >
                  {day.active ? (
                    <Check className="h-4 w-4 stroke-[2.75]" aria-hidden="true" />
                  ) : day.dayNum > 0 ? (
                    day.dayNum
                  ) : (
                    '·'
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Daily Goal Ring — Clean Data & Single CTA */}
        <section
          aria-labelledby="daily-goal-heading"
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="daily-goal-heading"
              className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1.5"
            >
              <Target className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
              <span>{isHi ? 'दैनिक लक्ष्य' : 'Daily Goal'}</span>
            </h2>
            <div
              role="group"
              aria-label="Daily target"
              className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800"
            >
              {DAILY_TARGET_CHOICES.map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => updateStudyGoal({ dailyTarget: num })}
                  aria-pressed={studyGoal.dailyTarget === num}
                  className={`h-7 min-w-[28px] rounded-md px-1.5 font-mono-num text-xs font-semibold transition-colors ${
                    studyGoal.dailyTarget === num
                      ? 'bg-white text-indigo-700 shadow-2xs dark:bg-slate-950 dark:text-indigo-300'
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 flex items-center gap-5">
            <div className="relative h-24 w-24 shrink-0">
              <svg viewBox="0 0 92 92" className="h-full w-full -rotate-90" aria-hidden="true">
                <circle
                  cx="46"
                  cy="46"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  className="text-slate-100 dark:text-slate-800"
                />
                <circle
                  cx="46"
                  cy="46"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringStrokeOffset}
                  className={
                    dailyGoalPct >= 100
                      ? 'text-emerald-600 dark:text-emerald-400 transition-all duration-300'
                      : 'text-indigo-600 dark:text-indigo-400 transition-all duration-300'
                  }
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono-num text-lg font-bold text-slate-900 dark:text-white leading-none">
                  {streak.todayActionsCount}/{studyGoal.dailyTarget}
                </span>
                <span className="mt-1 font-mono-num text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  {dailyGoalPct}%
                </span>
              </div>
            </div>

            <div className="min-w-0 flex-1 space-y-2.5">
              <p className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
                {dailyGoalPct >= 100
                  ? isHi
                    ? 'आज का लक्ष्य पूरा!'
                    : 'Target Hit!'
                  : isHi
                    ? `${remainingToday} शेष`
                    : `${remainingToday} left today`}
              </p>
              <Link
                href={resumeHref}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap"
              >
                <PlayCircle className="h-4 w-4" aria-hidden="true" />
                <span>
                  {latestReading
                    ? isHi
                      ? 'जारी रखें'
                      : 'Continue'
                    : isHi
                      ? 'शुरू करें'
                      : 'Start Studying'}
                </span>
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* Performance Row: Subjects & Quiz Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-stretch">
        {/* Subject Progress */}
        <section
          aria-labelledby="subject-progress-heading"
          className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75"
        >
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <h2
              id="subject-progress-heading"
              className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white"
            >
              {isHi ? 'विषय प्रगति' : 'Subjects'}
            </h2>
            <span className="font-mono-num text-sm font-bold text-indigo-700 dark:text-indigo-300">
              {syllabusCoveragePct}%
            </span>
          </div>

          {subjectStats.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isHi ? 'कोई विषय नहीं' : 'No subjects yet'}
            </p>
          ) : (
            <div className="space-y-3.5">
              {subjectStats.map((subj) => (
                <div key={subj.subjectName}>
                  <div className="flex items-baseline justify-between gap-2 text-xs sm:text-sm">
                    <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {subj.subjectName}
                    </span>
                    <div className="flex items-center gap-2 font-mono-num text-xs shrink-0">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {subj.completedCount}/{subj.totalPublished}
                      </span>
                      {subj.avgQuizAccuracy !== null && (
                        <>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            ·
                          </span>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            {subj.avgQuizAccuracy}%
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div
                    className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                    role="progressbar"
                    aria-valuenow={subj.completionPercent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${subj.subjectName} progress`}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        subj.completionPercent >= 80
                          ? 'bg-emerald-600 dark:bg-emerald-400'
                          : 'bg-indigo-600 dark:bg-indigo-400'
                      }`}
                      style={{ width: `${subj.completionPercent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Quiz Trend Chart */}
        <section
          aria-labelledby="quiz-trend-heading"
          className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75 flex flex-col"
        >
          <div className="flex items-baseline justify-between gap-2 mb-4">
            <h2
              id="quiz-trend-heading"
              className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white"
            >
              {isHi ? 'क्विज़ ट्रेंड' : 'Quiz Trend'}
            </h2>
            {quizAttempts.length > 0 && (
              <span className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400">
                Best {quizStats.bestAccuracy}%
              </span>
            )}
          </div>

          {quizChartData.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 py-8 px-4 text-center dark:border-slate-800">
              <Trophy className="h-6 w-6 text-amber-500/80" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                {isHi ? 'अभी कोई क्विज़ नहीं' : 'No quizzes yet'}
              </p>
              <Link
                href={buildExploreUrl(medium)}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
              >
                <span>{isHi ? 'क्विज़ शुरू करें' : 'Take a Quiz'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={quizChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={isDark ? '#1e293b' : '#e2e8f0'}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 50, 100]}
                    tick={{ fontSize: 11, fill: isDark ? '#94a3b8' : '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    unit="%"
                  />
                  <Tooltip
                    cursor={{ fill: isDark ? 'rgba(99,102,241,0.1)' : 'rgba(79,70,229,0.06)' }}
                    contentStyle={{
                      backgroundColor: isDark ? '#0f172a' : '#ffffff',
                      borderColor: isDark ? '#334155' : '#e2e8f0',
                      borderRadius: '0.75rem',
                      fontSize: '12px',
                      color: isDark ? '#f8fafc' : '#0f172a',
                    }}
                    formatter={(value) => [`${value ?? 0}%`, 'Accuracy']}
                    labelFormatter={(_, payload) => {
                      const row = payload?.[0]?.payload as { label?: string; score?: string } | undefined;
                      return row ? `${row.label} (${row.score})` : '';
                    }}
                  />
                  <Bar dataKey="accuracy" radius={[6, 6, 0, 0]} maxBarSize={36}>
                    {quizChartData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={
                          entry.accuracy >= 80
                            ? isDark
                              ? '#34d399'
                              : '#059669'
                            : entry.accuracy >= 50
                              ? isDark
                                ? '#818cf8'
                                : '#4f46e5'
                              : isDark
                                ? '#fbbf24'
                                : '#d97706'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Activity Row: Recent Chapters & Quiz History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4">
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
              {isHi ? 'हाल के अध्याय' : 'Recent Chapters'}
            </h2>
            <Link
              href={buildSavedUrl(medium)}
              className="font-mono-num text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
            >
              {isHi ? `सहेजे (${bookmarks.length})` : `Saved (${bookmarks.length})`} →
            </Link>
          </div>

          {progressList.length === 0 ? (
            <div className="mt-3 rounded-lg border border-dashed border-slate-200 py-6 px-4 text-center dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isHi ? 'अभी कोई अध्याय नहीं' : 'No chapters opened yet'}
              </p>
              <Link
                href={buildExploreUrl(medium)}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
              >
                <span>{isHi ? 'अध्याय देखें' : 'Browse Chapters'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {progressList.slice(0, 8).map((item, idx) => (
                <li key={item.chapterKey} className="py-2.5 first:pt-0 last:pb-0">
                  <Link
                    href={buildChapterUrl(
                      item.classSlug,
                      item.subjectSlug,
                      item.chapterSlug,
                      item.lastModule,
                      item.medium,
                    )}
                    className="flex items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 truncate">
                        {item.chapterTitle}
                      </p>
                      <div className="mt-0.5 flex items-center gap-x-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate">
                          {item.className} · {item.subjectName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                          {item.completed ? 'Done' : idx === 0 ? 'Reading' : 'Recent'}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono-num text-sm font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
                      {item.percentComplete}%
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
              {isHi ? 'क्विज़ इतिहास' : 'Quiz History'}
            </h2>
            <span className="font-mono-num text-xs font-semibold text-slate-500 dark:text-slate-400">
              {quizAttempts.length}
            </span>
          </div>

          {quizAttempts.length === 0 ? (
            <div className="mt-3 rounded-lg border border-dashed border-slate-200 py-6 px-4 text-center dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isHi ? 'अभी कोई प्रयास नहीं' : 'No quiz attempts yet'}
              </p>
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    <th className="py-1.5 pr-3 font-semibold">Quiz</th>
                    <th className="py-1.5 px-2 font-semibold text-right">Time</th>
                    <th className="py-1.5 px-2 font-semibold text-right">Score</th>
                    <th className="py-1.5 pl-2 font-semibold text-right">Acc.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {quizAttempts.slice(0, 10).map((att) => (
                    <tr key={att.id}>
                      <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-slate-100">
                        <span className="block truncate max-w-[220px] sm:max-w-xs">
                          {att.quizTitle || att.chapterTitle}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {typeof att.durationSeconds === 'number'
                          ? formatHumanDuration(att.durationSeconds)
                          : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {att.score}/{att.total}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono-num font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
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

      {/* Compact App Install Strip (auto-hidden in standalone PWA) */}
      {pwaState.status !== 'HIDDEN' && (
        <section className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Smartphone className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
            <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
              {pwaState.status === 'OPEN_APP'
                ? isHi
                  ? 'NCERT/CBSE ऐप इंस्टॉल है'
                  : 'NCERT/CBSE App Installed'
                : isHi
                  ? 'होम स्क्रीन पर ऐप इंस्टॉल करें'
                  : 'Install NCERT/CBSE App'}
            </span>
          </div>
          <PWAInstallButton medium={medium} />
        </section>
      )}
    </div>
  );
}
