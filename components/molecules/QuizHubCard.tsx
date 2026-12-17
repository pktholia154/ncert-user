'use client';

import React from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  formatHumanDuration,
  type CompletedQuizSnapshot,
  type NormalizedQuiz,
  type QuizSessionDraft,
} from '@/lib/quiz/analytics';

export interface CloudQuizSummary {
  latestScore: number;
  total: number;
  latestAccuracy: number;
  bestAccuracy: number;
  durationSeconds?: number;
  attemptsCount: number;
}

interface QuizHubCardProps {
  quiz: NormalizedQuiz;
  draft?: QuizSessionDraft;
  history: CompletedQuizSnapshot[];
  cloudSummary?: CloudQuizSummary | null;
  onStart: (quizId: string) => void;
  onResume: (quizId: string) => void;
  onRestart: (quizId: string) => void;
  onReview: (quizId: string) => void;
}

export function QuizHubCard({
  quiz,
  draft,
  history,
  cloudSummary = null,
  onStart,
  onResume,
  onRestart,
  onReview,
}: QuizHubCardProps) {
  const latestLocal = history[0] ?? null;
  const localBestAccuracy =
    history.length > 0 ? Math.max(...history.map((h) => h.accuracyPercent)) : null;

  const hasCompleted = Boolean(latestLocal || cloudSummary);
  const displayScore = latestLocal ? latestLocal.score : cloudSummary?.latestScore ?? 0;
  const displayTotal = latestLocal ? latestLocal.total : cloudSummary?.total ?? quiz.questions.length;
  const displayAccuracy = latestLocal
    ? latestLocal.accuracyPercent
    : cloudSummary?.latestAccuracy ?? 0;
  const displayDuration = latestLocal
    ? latestLocal.durationSeconds
    : cloudSummary?.durationSeconds;
  const bestAccuracy = Math.max(
    localBestAccuracy ?? -1,
    cloudSummary?.bestAccuracy ?? -1,
  );
  const totalAttemptsCount = Math.max(history.length, cloudSummary?.attemptsCount ?? 0);

  const draftAnsweredCount = draft ? Object.keys(draft.answers).length : 0;
  const hasDraft = Boolean(draft && draftAnsweredCount > 0);
  const draftProgressPct =
    quiz.questions.length > 0
      ? Math.round((draftAnsweredCount / quiz.questions.length) * 100)
      : 0;

  return (
    <article className="relative overflow-hidden rounded-xl border border-slate-200/90 bg-white px-2.5 py-2.5 sm:px-4 sm:py-3.5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/75 dark:hover:border-slate-700">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        {/* Compact Quick Metadata & Title */}
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 reader-meta text-slate-500 dark:text-slate-400 font-mono-num">
            <span className="font-sans font-semibold text-indigo-700 dark:text-indigo-300">
              Quiz {quiz.quizNumber}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-sans">{quiz.difficultyTier}</span>
            <span aria-hidden="true">·</span>
            <span>{quiz.questions.length} Qs</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-0.5">
              <Clock className="h-3 w-3" aria-hidden="true" />
              ~{quiz.estimatedMinutes}m
            </span>

            {hasDraft && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-sans font-semibold text-amber-700 dark:text-amber-300">
                  In Progress ({draftAnsweredCount}/{quiz.questions.length})
                </span>
              </>
            )}

            {!hasDraft && hasCompleted && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  {displayScore}/{displayTotal} ({displayAccuracy}%)
                </span>
                {(typeof displayDuration === 'number' ||
                  (totalAttemptsCount > 1 && bestAccuracy >= 0)) && (
                  <span className="hidden md:inline text-slate-400 dark:text-slate-500">
                    (
                    {[
                      typeof displayDuration === 'number'
                        ? formatHumanDuration(displayDuration)
                        : null,
                      totalAttemptsCount > 1 && bestAccuracy >= 0
                        ? `Best ${bestAccuracy}%`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    )
                  </span>
                )}
              </>
            )}
          </div>

          <h3 className="font-display reader-q font-semibold text-slate-900 dark:text-white leading-snug">
            {quiz.title}
          </h3>

          {quiz.focusTopics.length > 0 && (
            <p className="reader-meta text-slate-500 dark:text-slate-400 truncate">
              {quiz.focusTopics.slice(0, 3).join(' · ')}
            </p>
          )}
        </div>

        {/* Compact Single-Line Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {hasDraft ? (
            <>
              <button
                type="button"
                onClick={() => onRestart(quiz.quizId)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={() => onResume(quiz.quizId)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Resume</span>
              </button>
            </>
          ) : latestLocal ? (
            <>
              <button
                type="button"
                onClick={() => onRestart(quiz.quizId)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retake</span>
              </button>
              <button
                type="button"
                onClick={() => onReview(quiz.quizId)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Review</span>
              </button>
            </>
          ) : cloudSummary ? (
            <button
              type="button"
              onClick={() => onStart(quiz.quizId)}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retake</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onStart(quiz.quizId)}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
            >
              <span>Start Now</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Subtle Bottom Progress Strip for In-Progress or Completed */}
      {(hasDraft || hasCompleted) && (
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-0.5 bg-slate-100 dark:bg-slate-800"
        >
          <div
            className={`h-full transition-all duration-300 ${
              hasDraft
                ? 'bg-amber-500 dark:bg-amber-400'
                : displayAccuracy >= 75
                  ? 'bg-emerald-500 dark:bg-emerald-400'
                  : displayAccuracy >= 50
                    ? 'bg-indigo-500 dark:bg-indigo-400'
                    : 'bg-rose-500 dark:bg-rose-400'
            }`}
            style={{
              width: `${hasDraft ? draftProgressPct : displayAccuracy}%`,
            }}
          />
        </div>
      )}
    </article>
  );
}
