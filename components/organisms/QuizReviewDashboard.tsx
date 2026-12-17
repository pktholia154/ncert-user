'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Cloud,
  Flag,
  LogIn,
  MinusCircle,
  RotateCcw,
  Target,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { MathFormula } from '@/components/atoms/MathFormula';
import { RichAcademicText } from '@/components/atoms/RichAcademicText';
import { ContentBlockRenderer } from '@/components/organisms/ContentBlockRenderer';
import {
  analyzeQuizAttempt,
  formatDuration,
  formatHumanDuration,
  type BreakdownMetric,
  type CompletedQuizSnapshot,
  type NormalizedQuiz,
} from '@/lib/quiz/analytics';

interface QuizReviewDashboardProps {
  quiz: NormalizedQuiz;
  history: CompletedQuizSnapshot[];
  nextQuiz: NormalizedQuiz | null;
  notesHref?: string;
  solutionsHref?: string;
  savedToCloudNotice?: boolean;
  isSignedIn?: boolean;
  onSignInToSave?: () => void;
  onBackToHub: () => void;
  onRetakeFull: (quizId: string) => void;
  onPracticeMistakes: (quizId: string, questionIds: string[]) => void;
  onStartNextQuiz: (quizId: string) => void;
}

type ReviewFilter = 'all' | 'wrong' | 'correct' | 'skipped' | 'flagged';

function AccuracyRing({ percent, level }: { percent: number; level: string }) {
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, percent));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  const strokeClass =
    clamped >= 90
      ? 'stroke-emerald-500 dark:stroke-emerald-400'
      : clamped >= 75
        ? 'stroke-indigo-600 dark:stroke-indigo-400'
        : clamped >= 50
          ? 'stroke-amber-500 dark:stroke-amber-400'
          : 'stroke-rose-500 dark:stroke-rose-400';

  return (
    <div className="flex flex-col items-center shrink-0">
      <div className="relative h-28 w-28">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            strokeWidth="8"
            className="stroke-slate-100 dark:stroke-slate-800"
          />
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className={`transition-all duration-500 ${strokeClass}`}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white leading-none">
            {clamped}%
          </span>
          <span className="mt-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            Accuracy
          </span>
        </div>
      </div>
      <span className="mt-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
        {level}
      </span>
    </div>
  );
}

function BreakdownBarList({
  title,
  subtitle,
  rows,
}: {
  title: string;
  subtitle: string;
  rows: BreakdownMetric[];
}) {
  return (
    <section className="rounded-xl border border-slate-200/90 bg-white px-2.5 py-3 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75 space-y-3">
      <div>
        <h3 className="font-display reader-h4 font-semibold text-slate-900 dark:text-white">
          {title}
        </h3>
        <p className="reader-meta text-slate-500 dark:text-slate-400">{subtitle}</p>
      </div>

      <ul className="space-y-3">
        {rows.map((row) => {
          const statusLabel =
            row.accuracyPercent >= 80
              ? 'Strong'
              : row.accuracyPercent >= 50
                ? 'Review'
                : 'Focus';
          const barColor =
            row.accuracyPercent >= 80
              ? 'bg-emerald-500 dark:bg-emerald-400'
              : row.accuracyPercent >= 50
                ? 'bg-amber-500 dark:bg-amber-400'
                : 'bg-rose-500 dark:bg-rose-400';
          const statusTextColor =
            row.accuracyPercent >= 80
              ? 'text-emerald-700 dark:text-emerald-400'
              : row.accuracyPercent >= 50
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-rose-700 dark:text-rose-400';

          return (
            <li key={row.label} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                  {row.label}
                </span>
                <span className="font-mono-num text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                  {row.correct}/{row.total} · {row.accuracyPercent}%{' '}
                  <span className={`font-sans font-semibold ${statusTextColor}`}>
                    ({statusLabel})
                  </span>
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full ${barColor}`}
                  style={{ width: `${row.accuracyPercent}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function QuizReviewDashboard({
  quiz,
  history,
  nextQuiz,
  notesHref,
  solutionsHref,
  savedToCloudNotice = false,
  isSignedIn = false,
  onSignInToSave,
  onBackToHub,
  onRetakeFull,
  onPracticeMistakes,
  onStartNextQuiz,
}: QuizReviewDashboardProps) {
  const [selectedAttemptIdx, setSelectedAttemptIdx] = useState(0);
  const [filter, setFilter] = useState<ReviewFilter>('all');

  const safeIdx = Math.min(selectedAttemptIdx, Math.max(0, history.length - 1));
  const snapshot = history[safeIdx];
  const previousSnapshot = history[safeIdx + 1] ?? null;

  const analysis = useMemo(() => {
    if (!snapshot) return null;
    return analyzeQuizAttempt(quiz, snapshot.answers, snapshot.durationSeconds);
  }, [quiz, snapshot]);

  const missedQuestionIds = useMemo(() => {
    if (!snapshot) return [];
    return quiz.questions
      .filter((q) => snapshot.answers[q.id] !== q.correctIndex)
      .map((q) => q.id);
  }, [quiz.questions, snapshot]);

  const filteredItems = useMemo(() => {
    if (!snapshot) return [];
    return quiz.questions
      .map((q, idx) => {
        const chosen = snapshot.answers[q.id];
        const status: 'correct' | 'wrong' | 'skipped' =
          typeof chosen !== 'number'
            ? 'skipped'
            : chosen === q.correctIndex
              ? 'correct'
              : 'wrong';
        const isFlagged = snapshot.flaggedIds.includes(q.id);
        return { q, idx, chosen, status, isFlagged };
      })
      .filter((item) => {
        if (filter === 'all') return true;
        if (filter === 'flagged') return item.isFlagged;
        return item.status === filter;
      });
  }, [filter, quiz.questions, snapshot]);

  if (!snapshot || !analysis) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          No completed attempt found for this quiz yet.
        </p>
        <button
          type="button"
          onClick={onBackToHub}
          className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Quizzes</span>
        </button>
      </section>
    );
  }

  const accuracyDelta = previousSnapshot
    ? snapshot.accuracyPercent - previousSnapshot.accuracyPercent
    : null;
  const attemptNumber = history.length - safeIdx;
  const formattedDate = new Date(snapshot.completedAtIso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <section aria-label={`Quiz Review & Analysis: ${quiz.title}`} className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200/90 bg-white px-2.5 py-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900/75">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackToHub}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>All Quizzes</span>
          </button>
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
              {quiz.title} — Review & Analysis
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
              Attempt #{attemptNumber} · {formattedDate}
              {savedToCloudNotice && isSignedIn ? ' · Synced to Profile' : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {history.length > 1 && (
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <span className="sr-only">Select past attempt</span>
              <select
                value={safeIdx}
                onChange={(e) => {
                  setSelectedAttemptIdx(Number(e.target.value));
                  setFilter('all');
                }}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {history.map((att, idx) => (
                  <option key={att.attemptId} value={idx}>
                    Attempt #{history.length - idx} ({att.accuracyPercent}%)
                  </option>
                ))}
              </select>
            </label>
          )}

          <button
            type="button"
            onClick={() => onRetakeFull(quiz.quizId)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retake Quiz</span>
          </button>

          {nextQuiz && (
            <button
              type="button"
              onClick={() => onStartNextQuiz(nextQuiz.quizId)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
            >
              <span>Next: Quiz {nextQuiz.quizNumber}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Visitor Sign-in CTA to Save Quiz Score & Analytics */}
      {!isSignedIn && onSignInToSave && (
        <div
          role="region"
          aria-label="Sign in to save quiz analytics"
          className="rounded-xl border border-indigo-200/90 bg-indigo-50/65 px-3.5 py-3 dark:border-indigo-500/35 dark:bg-indigo-950/35 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-800 dark:text-slate-200">
            <Cloud
              className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400"
              aria-hidden="true"
            />
            <p>
              <span className="font-semibold text-slate-900 dark:text-white">
                Save this quiz score to your account:
              </span>{' '}
              Sign in with Google to record this result, update your streak, and sync analytics
              across devices.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignInToSave}
            className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign in to Save</span>
          </button>
        </div>
      )}

      {/* Hero Performance Summary Card */}
      <div className="rounded-xl border border-slate-200/90 bg-white px-2.5 py-3.5 sm:p-6 dark:border-slate-800 dark:bg-slate-900/75">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <AccuracyRing percent={analysis.accuracyPercent} level={analysis.masteryBand.label} />

          <div className="min-w-0 flex-1 space-y-4">
            <div>
              <p className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
                {analysis.masteryBand.summary}
              </p>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {analysis.masteryBand.nextAction}
              </p>
            </div>

            {/* 4-Metric Tabular Breakdown Strip */}
            <dl className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 sm:grid-cols-4 dark:border-slate-800">
              <div>
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Total Score
                </dt>
                <dd className="mt-0.5 font-mono-num text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  {analysis.score}/{analysis.total}
                </dd>
                {accuracyDelta !== null && (
                  <p
                    className={`mt-0.5 text-[11px] font-mono-num font-semibold ${
                      accuracyDelta > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : accuracyDelta < 0
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {accuracyDelta > 0 ? `+${accuracyDelta}%` : `${accuracyDelta}%`} vs prev
                  </p>
                )}
              </div>

              <div>
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Accuracy
                </dt>
                <dd className="mt-0.5 font-mono-num text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  {analysis.accuracyPercent}%
                </dd>
                {analysis.skippedCount > 0 && (
                  <p className="mt-0.5 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                    {analysis.attemptedAccuracyPercent}% attempted
                  </p>
                )}
              </div>

              <div>
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Answer Split
                </dt>
                <dd className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num text-xs font-semibold">
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {analysis.correctCount} ✓
                  </span>
                  <span className="text-rose-700 dark:text-rose-400">
                    {analysis.wrongCount} ✗
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {analysis.skippedCount} skipped
                  </span>
                </dd>
              </div>

              <div>
                <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Time & Pace
                </dt>
                <dd className="mt-0.5 font-mono-num text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  {formatDuration(analysis.durationSeconds)}
                </dd>
                <p className="mt-0.5 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                  {analysis.avgSecondsPerQuestion}s/Q · {analysis.paceLabel}
                </p>
              </div>
            </dl>

            {/* Targeted Next-Step Actions */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {missedQuestionIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPracticeMistakes(quiz.quizId, missedQuestionIds)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
                >
                  <Target className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Practice Missed Questions ({missedQuestionIds.length})</span>
                </button>
              )}

              {notesHref && (
                <Link
                  href={notesHref}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Revise Chapter Notes</span>
                </Link>
              )}

              {solutionsHref && analysis.accuracyPercent < 75 && (
                <Link
                  href={solutionsHref}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <span>NCERT Solutions</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Diagnostic Breakdown Panels */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {analysis.conceptBreakdown.length > 0 && (
          <BreakdownBarList
            title="Topic & Pattern Analysis"
            subtitle="Sorted by priority so you can revise weaker concepts first"
            rows={analysis.conceptBreakdown}
          />
        )}

        {analysis.bloomBreakdown.length > 0 ? (
          <BreakdownBarList
            title="Cognitive Skill Breakdown"
            subtitle="Accuracy across Bloom's taxonomy thinking levels"
            rows={analysis.bloomBreakdown}
          />
        ) : (
          <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75 space-y-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <h3 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                Strengths & Focus Areas
              </h3>
            </div>

            <div className="space-y-2.5 text-xs sm:text-sm">
              <div>
                <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Strong Areas (80%+)
                </p>
                <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                  {analysis.strongestConcepts.length > 0
                    ? analysis.strongestConcepts.join(' · ')
                    : 'Complete more questions accurately to build mastered topics.'}
                </p>
              </div>
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800">
                <p className="font-semibold text-rose-700 dark:text-rose-400">
                  Needs Attention (&lt;70%)
                </p>
                <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                  {analysis.weakestConcepts.length > 0
                    ? analysis.weakestConcepts.join(' · ')
                    : 'No weak areas flagged in this quiz.'}
                </p>
              </div>
            </div>

            {history.length > 1 && (
              <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Attempt Trend
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono-num text-xs text-slate-600 dark:text-slate-300">
                  {[...history]
                    .reverse()
                    .slice(-5)
                    .map((att, i, arr) => (
                      <React.Fragment key={att.attemptId}>
                        <span>
                          #{i + 1}: {att.accuracyPercent}% ({formatHumanDuration(att.durationSeconds)})
                        </span>
                        {i < arr.length - 1 && (
                          <span aria-hidden="true" className="text-slate-400">
                            →
                          </span>
                        )}
                      </React.Fragment>
                    ))}
                </div>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Question-by-Question Review List */}
      <section className="space-y-3.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
              Question-by-Question Review
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Compare your chosen option against the verified answer and explanation.
            </p>
          </div>

          {/* Interactive Filter Bar */}
          <div
            role="tablist"
            aria-label="Filter review questions"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
          >
            {(
              [
                { id: 'all', label: `All (${analysis.total})` },
                { id: 'wrong', label: `Wrong (${analysis.wrongCount})` },
                { id: 'correct', label: `Correct (${analysis.correctCount})` },
                { id: 'skipped', label: `Skipped (${analysis.skippedCount})` },
                ...(snapshot.flaggedIds.length > 0
                  ? [{ id: 'flagged' as const, label: `Flagged (${snapshot.flaggedIds.length})` }]
                  : []),
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[32px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-xs sm:text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
            No questions match the selected filter.
          </div>
        ) : (
          <ol className="space-y-3">
            {filteredItems.map(({ q, idx, chosen, status, isFlagged }) => (
              <li
                key={q.id}
                className="rounded-xl border border-slate-200/90 bg-white px-2.5 py-3 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75"
              >
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 reader-meta pb-2.5 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                      Q{idx + 1}
                    </span>
                    {status === 'correct' && (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Correct</span>
                      </span>
                    )}
                    {status === 'wrong' && (
                      <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400">
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Incorrect</span>
                      </span>
                    )}
                    {status === 'skipped' && (
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400">
                        <MinusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Skipped</span>
                      </span>
                    )}
                    {isFlagged && (
                      <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300">
                        <Flag className="h-3 w-3" aria-hidden="true" />
                        <span>Flagged</span>
                      </span>
                    )}
                  </div>

                  <span className="text-slate-500 dark:text-slate-400">
                    {q.conceptTag}
                    {q.bloomLevel ? ` · ${q.bloomLevel}` : ''}
                  </span>
                </div>

                {q.stimulusBlocks && q.stimulusBlocks.length > 0 && (
                  <div className="mt-2.5">
                    <ContentBlockRenderer blocks={q.stimulusBlocks} nested />
                  </div>
                )}

                <div className="mt-2.5 font-display reader-q font-semibold text-slate-900 dark:text-slate-100">
                  <RichAcademicText text={q.prompt} asBlock />
                </div>

                {q.latex && (
                  <div className="mt-2.5 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-950/60 overflow-x-auto">
                    <MathFormula latex={q.latex} displayMode />
                  </div>
                )}

                {/* Options */}
                <ul className="mt-3 grid grid-cols-1 gap-1.5 sm:gap-2 sm:grid-cols-2">
                  {q.options.map((opt, optIdx) => {
                    const isCorrectOpt = optIdx === q.correctIndex;
                    const isUserPick = chosen === optIdx;
                    const isWrongPick = isUserPick && !isCorrectOpt;

                    let optStyle =
                      'border-slate-200/80 bg-slate-50/40 text-slate-600 dark:border-slate-800 dark:bg-slate-950/30 dark:text-slate-400';
                    if (isCorrectOpt) {
                      optStyle =
                        'border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/45 dark:text-emerald-100';
                    } else if (isWrongPick) {
                      optStyle =
                        'border-rose-500 bg-rose-50 text-rose-950 dark:border-rose-500 dark:bg-rose-950/45 dark:text-rose-100';
                    }

                    return (
                      <li
                        key={optIdx}
                        className={`flex items-start justify-between gap-2 rounded-lg border px-2.5 py-2 reader-sub ${optStyle}`}
                      >
                        <span className="flex items-start gap-2 min-w-0">
                          <span className="font-mono-num font-semibold shrink-0">
                            ({String.fromCharCode(65 + optIdx)})
                          </span>
                          <span className="min-w-0 overflow-x-auto">
                            <RichAcademicText text={opt} />
                          </span>
                        </span>

                        {isCorrectOpt && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{isUserPick ? 'Your Answer' : 'Correct'}</span>
                          </span>
                        )}
                        {isWrongPick && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 whitespace-nowrap shrink-0">
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Your Answer</span>
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>

                {/* Verified Explanation */}
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-2.5 sm:p-3 reader-sub text-slate-700 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300 space-y-1">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    {status === 'correct'
                      ? 'Verified Explanation'
                      : status === 'wrong'
                        ? 'Concept Correction'
                        : 'Solution Note'}
                  </p>
                  <RichAcademicText text={q.explanation} asBlock />
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </section>
  );
}
