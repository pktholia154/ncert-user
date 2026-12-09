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

interface QuizHubCardProps {
  quiz: NormalizedQuiz;
  draft?: QuizSessionDraft;
  history: CompletedQuizSnapshot[];
  onStart: (quizId: string) => void;
  onResume: (quizId: string) => void;
  onRestart: (quizId: string) => void;
  onReview: (quizId: string) => void;
}

export function QuizHubCard({
  quiz,
  draft,
  history,
  onStart,
  onResume,
  onRestart,
  onReview,
}: QuizHubCardProps) {
  const latest = history[0] ?? null;
  const bestAccuracy =
    history.length > 0 ? Math.max(...history.map((h) => h.accuracyPercent)) : null;

  const draftAnsweredCount = draft ? Object.keys(draft.answers).length : 0;
  const hasDraft = Boolean(draft && draftAnsweredCount > 0);
  const draftProgressPct =
    quiz.questions.length > 0
      ? Math.round((draftAnsweredCount / quiz.questions.length) * 100)
      : 0;

  let draftCorrect = 0;
  if (draft) {
    for (const q of quiz.questions) {
      if (draft.answers[q.id] === q.correctIndex) {
        draftCorrect += 1;
      }
    }
  }

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/75 dark:hover:border-slate-700">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-1.5">
          {/* Quiet unboxed metadata line */}
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            <span className="font-sans font-semibold text-indigo-700 dark:text-indigo-300">
              Quiz {quiz.quizNumber}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-sans">{quiz.difficultyTier}</span>
            <span aria-hidden="true">·</span>
            <span>{quiz.questions.length} Qs</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" aria-hidden="true" />
              ~{quiz.estimatedMinutes} min
            </span>
          </div>

          <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white leading-snug">
            {quiz.title}
          </h3>

          {quiz.focusTopics.length > 0 && (
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Focus: {quiz.focusTopics.slice(0, 4).join(' · ')}
            </p>
          )}
        </div>

        {/* Status Summary Metric (Right Column on Desktop) */}
        <div className="shrink-0 sm:text-right">
          {hasDraft ? (
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                In Progress
              </p>
              <p className="font-mono-num text-xs text-slate-600 dark:text-slate-300">
                {draftAnsweredCount}/{quiz.questions.length} answered · {draftCorrect} correct
              </p>
            </div>
          ) : latest ? (
            <div className="space-y-0.5">
              <p className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {latest.score}/{latest.total} ({latest.accuracyPercent}%)
                </span>
              </p>
              <p className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                {formatHumanDuration(latest.durationSeconds)}
                {history.length > 1 && bestAccuracy !== null
                  ? ` · Best ${bestAccuracy}% (${history.length} tries)`
                  : ''}
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">Not started</p>
          )}
        </div>
      </div>

      {/* Progress Bar for In-Progress or Completed Quizzes */}
      {(hasDraft || latest) && (
        <div className="mt-3.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                hasDraft
                  ? 'bg-amber-500 dark:bg-amber-400'
                  : (latest?.accuracyPercent ?? 0) >= 75
                    ? 'bg-emerald-500 dark:bg-emerald-400'
                    : (latest?.accuracyPercent ?? 0) >= 50
                      ? 'bg-indigo-500 dark:bg-indigo-400'
                      : 'bg-rose-500 dark:bg-rose-400'
              }`}
              style={{
                width: `${hasDraft ? draftProgressPct : latest?.accuracyPercent ?? 0}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Action Footer */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
        <div className="text-[11px] text-slate-500 dark:text-slate-400">
          {hasDraft
            ? 'Your answers are saved automatically.'
            : latest
              ? 'View detailed concept analysis or retake to improve.'
              : 'Instant right/wrong feedback with verified explanations.'}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasDraft ? (
            <>
              <button
                type="button"
                onClick={() => onRestart(quiz.quizId)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={() => onResume(quiz.quizId)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Resume Quiz</span>
              </button>
            </>
          ) : latest ? (
            <>
              <button
                type="button"
                onClick={() => onRestart(quiz.quizId)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retake Quiz</span>
              </button>
              <button
                type="button"
                onClick={() => onReview(quiz.quizId)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Review Analysis</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onStart(quiz.quizId)}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
            >
              <span>Start Quiz</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
