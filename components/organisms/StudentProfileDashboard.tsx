'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Award,
  BarChart3,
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
  TrendingUp,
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
    () => computeStreakSummary(progressList, quizAttempts, bookmarks, activityDates, clientNow),
    [progressList, quizAttempts, bookmarks, activityDates, clientNow],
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
  const ringRadius = 32;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringStrokeOffset = ringCircumference - (dailyGoalPct / 100) * ringCircumference;

  // Prepare chronological chart data for last 8 quiz attempts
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

  const displayName = user?.displayName || (isHi ? 'NCERT विद्यार्थी' : 'Student Learner');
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
        setCacheRefreshedMsg('Catalog & sitemap refreshed');
      } else {
        setCacheRefreshedMsg('Could not refresh cache');
      }
    } catch {
      setCacheRefreshedMsg('Could not refresh cache');
    } finally {
      setRefreshingCache(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Student Profile & Identity Hero Card */}
      <section
        aria-label="Student profile summary"
        className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5 min-w-0">
            <InitialsAvatar name={displayName} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  {displayName}
                </h2>
                <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 font-mono-num">
                  · Lv.{rank.level} {isHi ? rank.titleHi : rank.title}
                </span>
              </div>

              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                <Cloud className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
                <span>
                  {user
                    ? `${user.email || 'Google Account'} · Synced with Firebase`
                    : isHi
                      ? 'स्थानीय रूप से सहेजा गया · सभी डिवाइस पर सिंक के लिए साइन इन करें'
                      : 'Saved on this device · Sign in with Google to sync across devices'}
                </span>
              </p>

              {/* Honest Milestone Rank Bar */}
              <div className="mt-2.5 max-w-md">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                  <span className="inline-flex items-center gap-1 font-sans font-medium text-slate-700 dark:text-slate-300">
                    <Award className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    {rank.points} pts
                  </span>
                  <span>
                    {rank.progressPercent < 100
                      ? `Next: ${isHi ? rank.nextTitleHi : rank.nextTitle} (${rank.nextLevelPoints} pts)`
                      : isHi
                        ? 'उच्चतम स्तर प्राप्त'
                        : 'Top Milestone Reached'}
                  </span>
                </div>
                <div
                  className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                  role="progressbar"
                  aria-valuenow={rank.progressPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Progress toward next student rank"
                >
                  <div
                    className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-300"
                    style={{ width: `${rank.progressPercent}%` }}
                  />
                </div>
              </div>

              {authError && (
                <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {authError}
                </p>
              )}
            </div>
          </div>

          {/* Account & Focus Class Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {classOptions.length > 0 && (
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span className="sr-only">Select focus class</span>
                <select
                  value={studyGoal.focusClassSlug}
                  onChange={(e) => updateStudyGoal({ focusClassSlug: e.target.value })}
                  aria-label="Focus class for syllabus analytics"
                  className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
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
                title="Purge cached curriculum hubs, catalog manifest, and sitemaps"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-950 whitespace-nowrap"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshingCache ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {refreshingCache
                    ? 'Refreshing...'
                    : cacheRefreshedMsg || 'Refresh Catalog Cache'}
                </span>
              </button>
            )}

            {user ? (
              <button
                type="button"
                onClick={signOutUser}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isHi ? 'साइन आउट' : 'Sign out'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={signingIn}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{signingIn ? 'Connecting...' : 'Sign in with Google'}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 4-Column Key Analytics KPI Strip */}
      <section aria-label="Study key performance metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isHi ? 'अध्ययन स्ट्रीक' : 'Study Streak'}
            </span>
            <Flame className="h-4 w-4 text-amber-500 shrink-0" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono-num text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-none">
            {streak.currentStreak}{' '}
            <span className="text-xs font-sans font-medium text-slate-500 dark:text-slate-400">
              {streak.currentStreak === 1 ? 'day' : 'days'}
            </span>
          </p>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
            Best: {streak.longestStreak}d · {streak.activeDaysThisWeek}/7 this week
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isHi ? 'अध्याय प्रगति' : 'Chapters Progress'}
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono-num text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-none">
            {completedChapters}
            <span className="text-sm font-normal text-slate-400 dark:text-slate-500">
              /{progressList.length}
            </span>
          </p>
          <p className="mt-1.5 text-[11px] text-emerald-700 dark:text-emerald-400 font-mono-num font-medium">
            {syllabusCoveragePct}% of {studyGoal.focusClassSlug === 'all' ? 'syllabus' : 'class'} done
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isHi ? 'क्विज़ सटीकता' : 'Quiz Accuracy'}
            </span>
            <Trophy className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono-num text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-none">
            {quizAttempts.length > 0 ? `${quizStats.avgAccuracy}%` : '—'}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
            {quizAttempts.length > 0
              ? `${quizAttempts.length} quizzes · ${quizStats.totalMcqs} MCQs`
              : 'Take a quiz to track'}
          </p>
        </div>

        <Link
          href={buildSavedUrl(medium)}
          className="group rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 transition-colors hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-indigo-700"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
              {isHi ? 'सहेजी प्राथमिकताएँ' : 'Saved Queue'}
            </span>
            <Bookmark className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
          </div>
          <p className="mt-1.5 font-mono-num text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-none">
            {bookmarks.length}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
            {highPrioritySavedCount} high priority · Manage →
          </p>
        </Link>
      </section>

      {/* Streak Consistency Strip + Today's Daily Goal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-stretch">
        {/* 7-Day Activity Consistency Card */}
        <section
          aria-labelledby="weekly-streak-heading"
          className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 flex flex-col justify-between"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2
                id="weekly-streak-heading"
                className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1.5"
              >
                <Flame className="h-4 w-4 text-amber-500 shrink-0" aria-hidden="true" />
                <span>{isHi ? '7-दिवसीय अध्ययन निरंतरता' : '7-Day Study Consistency'}</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                {streak.activeToday
                  ? isHi
                    ? 'बहुत बढ़िया! आज की अध्ययन गतिविधि दर्ज हो चुकी है।'
                    : 'Great momentum — your study streak is active today.'
                  : isHi
                    ? 'अपनी स्ट्रीक जारी रखने के लिए आज कम से कम 1 अध्याय पढ़ें या क्विज़ हल करें।'
                    : 'Open any chapter or complete a quiz today to extend your streak.'}
              </p>
            </div>
            <span className="font-mono-num text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
              {streak.activeDaysThisWeek}/7 days
            </span>
          </div>

          <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2">
            {streak.last7Days.map((day) => (
              <div
                key={day.dateKey}
                className={`flex flex-col items-center justify-center rounded-xl border py-2.5 px-1 text-center transition-colors ${
                  day.active
                    ? 'border-emerald-200 bg-emerald-50/80 dark:border-emerald-800/80 dark:bg-emerald-950/40'
                    : day.isToday
                      ? 'border-indigo-300 bg-indigo-50/40 dark:border-indigo-700 dark:bg-indigo-950/30'
                      : 'border-slate-200/80 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/40'
                }`}
              >
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  {day.dayShort}
                </span>
                <div
                  className={`mt-1.5 flex h-7 w-7 items-center justify-center rounded-full font-mono-num text-xs font-bold ${
                    day.active
                      ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                      : day.isToday
                        ? 'border border-indigo-400 text-indigo-700 dark:text-indigo-300'
                        : 'text-slate-400 dark:text-slate-600'
                  }`}
                >
                  {day.active ? (
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                  ) : day.dayNum > 0 ? (
                    day.dayNum
                  ) : (
                    '·'
                  )}
                </div>
                <span className="mt-1 text-[9px] font-medium text-slate-500 dark:text-slate-400">
                  {day.isToday ? 'Today' : day.active ? 'Done' : '—'}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Daily Study Goal Ring Card */}
        <section
          aria-labelledby="daily-goal-heading"
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="daily-goal-heading"
              className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1.5"
            >
              <Target className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
              <span>{isHi ? 'दैनिक अध्ययन लक्ष्य' : 'Daily Study Goal'}</span>
            </h2>
            <div className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              {DAILY_TARGET_CHOICES.map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => updateStudyGoal({ dailyTarget: num })}
                  aria-pressed={studyGoal.dailyTarget === num}
                  className={`h-6 min-w-[26px] rounded-md px-1.5 font-mono-num text-[11px] font-semibold transition-colors ${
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

          <div className="mt-3 flex items-center gap-4">
            <div className="relative h-20 w-20 shrink-0">
              <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90" aria-hidden="true">
                <circle
                  cx="40"
                  cy="40"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  className="text-slate-100 dark:text-slate-800"
                />
                <circle
                  cx="40"
                  cy="40"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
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
                <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-white leading-none">
                  {streak.todayActionsCount}/{studyGoal.dailyTarget}
                </span>
                <span className="mt-0.5 text-[9px] font-medium text-slate-500 dark:text-slate-400">
                  today
                </span>
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                {dailyGoalPct >= 100
                  ? isHi
                    ? 'आज का लक्ष्य पूरा हुआ!'
                    : 'Daily Goal Achieved!'
                  : isHi
                    ? `${Math.max(0, studyGoal.dailyTarget - streak.todayActionsCount)} और अध्ययन सत्र शेष`
                    : `${Math.max(0, studyGoal.dailyTarget - streak.todayActionsCount)} more study ${
                        studyGoal.dailyTarget - streak.todayActionsCount === 1
                          ? 'session'
                          : 'sessions'
                      } to hit today's target`}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Reading chapters and finishing MCQ quizzes both count toward your daily goal.
              </p>
              <Link
                href={resumeHref}
                className="mt-2.5 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950"
              >
                <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{latestReading ? 'Continue Reading' : 'Start Studying'}</span>
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* Data Analytics: Subject-Wise Syllabus Progress & Quiz Performance Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4 items-stretch">
        {/* Subject-Wise Progress */}
        <section
          aria-labelledby="subject-progress-heading"
          className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70"
        >
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <h2
              id="subject-progress-heading"
              className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1.5"
            >
              <BarChart3 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
              <span>{isHi ? 'विषय-वार पाठ्यक्रम प्रगति' : 'Subject-Wise Progress'}</span>
            </h2>
            <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
              {subjectStats.length} subjects
            </span>
          </div>

          {subjectStats.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Published subjects will appear here as you explore the curriculum.
            </p>
          ) : (
            <div className="space-y-3">
              {subjectStats.map((subj) => (
                <div key={subj.subjectName}>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {subj.subjectName}
                    </span>
                    <div className="flex items-center gap-2 font-mono-num text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      <span>
                        {subj.completedCount}/{subj.totalPublished} done
                      </span>
                      {subj.avgQuizAccuracy !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                            {subj.avgQuizAccuracy}% quiz
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div
                    className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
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
                      style={{ width: `${Math.max(subj.completionPercent, subj.startedCount > 0 ? 6 : 0)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Quiz Accuracy Trend Chart (Recharts) */}
        <section
          aria-labelledby="quiz-trend-heading"
          className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 flex flex-col"
        >
          <div className="flex items-baseline justify-between gap-2 mb-3">
            <h2
              id="quiz-trend-heading"
              className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1.5"
            >
              <TrendingUp className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span>{isHi ? 'क्विज़ सटीकता विश्लेषण' : 'Quiz Accuracy Trend'}</span>
            </h2>
            {quizAttempts.length > 0 && (
              <span className="text-[11px] font-mono-num text-emerald-700 dark:text-emerald-400 font-semibold">
                Best: {quizStats.bestAccuracy}%
              </span>
            )}
          </div>

          {quizChartData.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 p-6 text-center dark:border-slate-800">
              <Trophy className="h-7 w-7 text-amber-500/80" aria-hidden="true" />
              <p className="mt-2 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                {isHi ? 'अभी कोई क्विज़ डेटा नहीं है' : 'No Quiz Analytics Yet'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                Complete any chapter MCQ quiz to unlock accuracy trends and mastery insights.
              </p>
              <Link
                href={buildExploreUrl(medium)}
                className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
              >
                <span>Find a Chapter Quiz</span>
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
                    ticks={[0, 25, 50, 75, 100]}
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

      {/* Contextual App Installation Card (hidden automatically inside standalone PWA) */}
      {pwaState.status !== 'HIDDEN' && (
        <section className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 sm:gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-700 text-white shadow-2xs dark:bg-teal-600">
                <Smartphone className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                  {pwaState.status === 'OPEN_APP'
                    ? isHi
                      ? 'NCERT+ ऐप आपके डिवाइस पर इंस्टॉल है'
                      : 'NCERT+ Studio Is Installed on This Device'
                    : isHi
                      ? 'होम स्क्रीन पर NCERT+ ऐप इंस्टॉल करें'
                      : 'Install NCERT+ Studio on Your Home Screen'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {pwaState.status === 'OPEN_APP'
                    ? 'Switch directly to the installed app for a distraction-free, full-screen study workspace.'
                    : 'One-tap install with instant launch and offline access to visited chapters.'}
                </p>
              </div>
            </div>
            <PWAInstallButton medium={medium} />
          </div>
        </section>
      )}

      {/* Recent Chapters (with Green Tick labels) & Quiz History Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-4">
        <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>{isHi ? 'हाल के अध्याय' : 'Recent Chapters'}</span>
            </h2>
            <Link
              href={buildSavedUrl(medium)}
              className="text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
            >
              Saved ({bookmarks.length})
            </Link>
          </div>

          {progressList.length === 0 ? (
            <div className="mt-3 rounded-lg border border-dashed border-slate-200 p-4 text-center dark:border-slate-800">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                No chapters opened yet. Start reading any NCERT chapter to build your streak.
              </p>
              <Link
                href={buildExploreUrl(medium)}
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
              >
                Explore Published Chapters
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
                    className="flex items-center justify-between gap-2.5 group"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 truncate">
                        {item.chapterTitle}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="capitalize">
                          {item.className} · {item.subjectName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          {item.completed ? 'Done' : idx === 0 ? 'Reading' : 'Recent'}
                        </span>
                      </div>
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

        <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>{isHi ? 'हाल के MCQ क्विज़ परिणाम' : 'Recent MCQ Quiz Attempts'}</span>
          </h2>
          {quizAttempts.length === 0 ? (
            <p className="mt-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              No quizzes completed yet. Complete any chapter quiz to record scores, timing, and mastery trends.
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
                  {quizAttempts.slice(0, 10).map((att) => (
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
      </div>
    </div>
  );
}
