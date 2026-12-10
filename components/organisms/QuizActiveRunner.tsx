'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flag,
  LayoutList,
  Send,
  Square,
  XCircle,
} from 'lucide-react';
import { MathFormula } from '@/components/atoms/MathFormula';
import { RichAcademicText } from '@/components/atoms/RichAcademicText';
import { ContentBlockRenderer } from '@/components/organisms/ContentBlockRenderer';
import {
  formatDuration,
  type NormalizedQuiz,
  type QuizSessionDraft,
} from '@/lib/quiz/analytics';
import type { QuizQuestion } from '@/lib/types/curriculum';

interface QuizActiveRunnerProps {
  quiz: NormalizedQuiz;
  initialDraft?: QuizSessionDraft;
  isMistakeDrill?: boolean;
  onDraftChange: (draft: QuizSessionDraft) => void;
  onSubmit: (payload: {
    answers: Record<string, number>;
    flaggedIds: string[];
    durationSeconds: number;
  }) => void;
  onExit: () => void;
}

type RunnerLayoutMode = 'focus' | 'list';

export function QuizActiveRunner({
  quiz,
  initialDraft,
  isMistakeDrill = false,
  onDraftChange,
  onSubmit,
  onExit,
}: QuizActiveRunnerProps) {
  const [answers, setAnswers] = useState<Record<string, number>>(
    () => initialDraft?.answers ?? {},
  );
  const [flaggedIds, setFlaggedIds] = useState<string[]>(
    () => initialDraft?.flaggedIds ?? [],
  );
  const [secondsElapsed, setSecondsElapsed] = useState<number>(
    () => initialDraft?.secondsElapsed ?? 0,
  );
  const [currentIndex, setCurrentIndex] = useState<number>(() => {
    const raw = initialDraft?.currentIndex ?? 0;
    return Math.min(Math.max(0, raw), Math.max(0, quiz.questions.length - 1));
  });
  const [layoutMode, setLayoutMode] = useState<RunnerLayoutMode>('focus');
  const [confirmUnanswered, setConfirmUnanswered] = useState(false);

  const totalQuestions = quiz.questions.length;

  // Live timer
  useEffect(() => {
    const id = window.setInterval(() => {
      setSecondsElapsed((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Persist draft smoothly when answers, flags, or question index change
  const persistDraft = useCallback(
    (
      nextAnswers: Record<string, number>,
      nextFlagged: string[],
      nextIndex: number,
      nextSeconds: number,
    ) => {
      if (isMistakeDrill) return;
      onDraftChange({
        quizId: quiz.quizId,
        answers: nextAnswers,
        flaggedIds: nextFlagged,
        secondsElapsed: nextSeconds,
        currentIndex: nextIndex,
        updatedAtIso: new Date().toISOString(),
      });
    },
    [isMistakeDrill, onDraftChange, quiz.quizId],
  );

  // Live tallies
  const stats = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    for (const q of quiz.questions) {
      const chosen = answers[q.id];
      if (typeof chosen === 'number') {
        if (chosen === q.correctIndex) correct += 1;
        else wrong += 1;
      }
    }
    const answered = correct + wrong;
    const remaining = totalQuestions - answered;
    const progressPct = totalQuestions > 0 ? Math.round((answered / totalQuestions) * 100) : 0;
    return { correct, wrong, answered, remaining, progressPct };
  }, [answers, quiz.questions, totalQuestions]);

  // Immediate right/wrong reveal — once chosen, the answer is locked for honest scoring
  const handleSelectOption = useCallback(
    (questionId: string, optionIdx: number) => {
      if (typeof answers[questionId] === 'number') return;
      const nextAnswers = { ...answers, [questionId]: optionIdx };
      setAnswers(nextAnswers);
      setConfirmUnanswered(false);
      persistDraft(nextAnswers, flaggedIds, currentIndex, secondsElapsed);
    },
    [answers, currentIndex, flaggedIds, persistDraft, secondsElapsed],
  );

  const handleToggleFlag = useCallback(
    (questionId: string) => {
      const exists = flaggedIds.includes(questionId);
      const nextFlagged = exists
        ? flaggedIds.filter((id) => id !== questionId)
        : [...flaggedIds, questionId];
      setFlaggedIds(nextFlagged);
      persistDraft(answers, nextFlagged, currentIndex, secondsElapsed);
    },
    [answers, currentIndex, flaggedIds, persistDraft, secondsElapsed],
  );

  const handleJumpTo = useCallback(
    (index: number) => {
      const clamped = Math.min(Math.max(0, index), Math.max(0, totalQuestions - 1));
      setCurrentIndex(clamped);
      persistDraft(answers, flaggedIds, clamped, secondsElapsed);
      if (layoutMode === 'list') {
        const target = document.getElementById(`quiz-q-${quiz.questions[clamped]?.id}`);
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [answers, flaggedIds, layoutMode, persistDraft, quiz.questions, secondsElapsed, totalQuestions],
  );

  const handleRequestSubmit = useCallback(() => {
    if (stats.remaining > 0 && !confirmUnanswered) {
      setConfirmUnanswered(true);
      return;
    }
    onSubmit({
      answers,
      flaggedIds,
      durationSeconds: secondsElapsed,
    });
  }, [answers, confirmUnanswered, flaggedIds, onSubmit, secondsElapsed, stats.remaining]);

  // Desktop keyboard shortcuts in Focus mode
  useEffect(() => {
    if (layoutMode !== 'focus') return;
    const currentQ = quiz.questions[currentIndex];
    if (!currentQ) return;

    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const key = event.key.toLowerCase();
      if (key === 'arrowright') {
        if (currentIndex < totalQuestions - 1) {
          event.preventDefault();
          handleJumpTo(currentIndex + 1);
        }
        return;
      }
      if (key === 'arrowleft') {
        if (currentIndex > 0) {
          event.preventDefault();
          handleJumpTo(currentIndex - 1);
        }
        return;
      }
      if (key === 'f') {
        event.preventDefault();
        handleToggleFlag(currentQ.id);
        return;
      }

      const keyMap: Record<string, number> = {
        '1': 0,
        '2': 1,
        '3': 2,
        '4': 3,
        a: 0,
        b: 1,
        c: 2,
        d: 3,
      };
      if (key in keyMap) {
        const idx = keyMap[key];
        if (idx < currentQ.options.length && typeof answers[currentQ.id] !== 'number') {
          event.preventDefault();
          handleSelectOption(currentQ.id, idx);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    answers,
    currentIndex,
    handleJumpTo,
    handleSelectOption,
    handleToggleFlag,
    layoutMode,
    quiz.questions,
    totalQuestions,
  ]);

  const handleExitWithSave = () => {
    persistDraft(answers, flaggedIds, currentIndex, secondsElapsed);
    onExit();
  };

  const renderQuestionCard = (q: QuizQuestion, qIdx: number) => {
    const chosen = answers[q.id];
    const hasAnswered = typeof chosen === 'number';
    const isCorrect = hasAnswered && chosen === q.correctIndex;
    const isWrong = hasAnswered && chosen !== q.correctIndex;
    const isFlagged = flaggedIds.includes(q.id);
    const correctLetter = String.fromCharCode(65 + q.correctIndex);

    return (
      <article
        key={q.id}
        id={`quiz-q-${q.id}`}
        className="scroll-mt-24 rounded-xl border border-slate-200/90 bg-white px-2.5 py-3 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75"
      >
        {/* Question Meta & Flag Control */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 reader-meta text-slate-500 dark:text-slate-400 font-mono-num">
            <span className="font-semibold text-indigo-700 dark:text-indigo-300">
              Question {qIdx + 1} of {totalQuestions}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-sans">{q.conceptTag}</span>
            {q.bloomLevel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-sans">{q.bloomLevel}</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleToggleFlag(q.id)}
            aria-pressed={isFlagged}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              isFlagged
                ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Flag className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isFlagged ? 'Flagged' : 'Flag'}</span>
          </button>
        </div>

        {/* Optional Stimulus Blocks (diagrams, tables, charts, scenarios) */}
        {q.stimulusBlocks && q.stimulusBlocks.length > 0 && (
          <div className="mt-3">
            <ContentBlockRenderer blocks={q.stimulusBlocks} nested />
          </div>
        )}

        {/* Question Prompt */}
        <div className="mt-3 font-display reader-q font-semibold text-slate-900 dark:text-slate-100">
          <RichAcademicText text={q.prompt} asBlock />
        </div>

        {q.latex && (
          <div className="mt-2.5 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-2 sm:px-3.5 sm:py-2.5 dark:border-slate-800 dark:bg-slate-950/60 overflow-x-auto">
            <MathFormula latex={q.latex} displayMode />
          </div>
        )}

        {/* Options Grid with Immediate Right / Wrong Reveal */}
        <div
          className="mt-4 grid grid-cols-1 gap-2.5"
          role="radiogroup"
          aria-label={`Options for Question ${qIdx + 1}`}
        >
          {q.options.map((opt, optIdx) => {
            const isSelected = chosen === optIdx;
            const isCorrectOption = optIdx === q.correctIndex;
            const showAsCorrect = hasAnswered && isCorrectOption;
            const showAsWrong = hasAnswered && isSelected && !isCorrectOption;
            const dimUnselected = hasAnswered && !isSelected && !isCorrectOption;

            let optionClasses =
              'border-slate-200 bg-white text-slate-800 hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/30';

            if (showAsCorrect) {
              optionClasses =
                'border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/45 dark:text-emerald-100';
            } else if (showAsWrong) {
              optionClasses =
                'border-rose-500 bg-rose-50 text-rose-950 dark:border-rose-500 dark:bg-rose-950/45 dark:text-rose-100';
            } else if (dimUnselected) {
              optionClasses =
                'border-slate-200/70 bg-slate-50/50 text-slate-500 opacity-70 dark:border-slate-800 dark:bg-slate-950/30 dark:text-slate-400';
            }

            return (
              <button
                key={optIdx}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={hasAnswered}
                onClick={() => handleSelectOption(q.id, optIdx)}
                className={`flex min-h-[48px] w-full items-center justify-between gap-2.5 rounded-xl border px-2.5 py-2.5 sm:px-3.5 text-left reader-body transition-colors ${optionClasses} ${
                  hasAnswered ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                <span className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border font-mono-num text-xs font-semibold ${
                      showAsCorrect
                        ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-400 dark:bg-emerald-500 dark:text-slate-950'
                        : showAsWrong
                          ? 'border-rose-600 bg-rose-600 text-white dark:border-rose-400 dark:bg-rose-500 dark:text-slate-950'
                          : 'border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {String.fromCharCode(65 + optIdx)}
                  </span>
                  <span className="leading-snug min-w-0 overflow-x-auto pt-0.5">
                    <RichAcademicText text={opt} />
                  </span>
                </span>

                {showAsCorrect && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>{isSelected ? 'Correct' : 'Correct Answer'}</span>
                  </span>
                )}
                {showAsWrong && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-300 whitespace-nowrap shrink-0">
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Incorrect</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Immediate Verified Explanation Reveal */}
        {hasAnswered && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            role="status"
            aria-live="polite"
            className={`mt-3.5 rounded-xl border px-3 py-2.5 sm:p-4 reader-sub space-y-1.5 ${
              isCorrect
                ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/60 dark:bg-emerald-950/25'
                : 'border-rose-200 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/25'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2 font-display reader-q font-semibold">
              {isCorrect ? (
                <>
                  <CheckCircle2
                    className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-emerald-900 dark:text-emerald-200">
                    Correct — Verified Explanation
                  </span>
                </>
              ) : (
                <>
                  <XCircle
                    className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-rose-900 dark:text-rose-200">
                    Incorrect — Correct option is ({correctLetter})
                  </span>
                </>
              )}
            </div>
            <div className="text-slate-700 dark:text-slate-200">
              <RichAcademicText text={q.explanation} asBlock />
            </div>
          </motion.div>
        )}

        {/* Focus-mode Next / Prev inline navigation */}
        {layoutMode === 'focus' && (
          <div className="mt-5 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={qIdx === 0}
              onClick={() => handleJumpTo(qIdx - 1)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Previous</span>
            </button>

            {qIdx < totalQuestions - 1 ? (
              <button
                type="button"
                onClick={() => handleJumpTo(qIdx + 1)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  hasAnswered
                    ? 'bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span>{hasAnswered ? 'Next Question' : 'Skip for Now'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRequestSubmit}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 whitespace-nowrap shrink-0"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isMistakeDrill ? 'Finish Mistake Drill' : 'Submit & View Analysis'}</span>
              </button>
            )}
          </div>
        )}
      </article>
    );
  };

  return (
    <section aria-label={`Active Quiz: ${quiz.title}`} className="space-y-4">
      {/* Top Quiz Header & Live Telemetry Bar */}
      <div className="rounded-xl border border-slate-200/90 bg-white px-2.5 py-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900/75 space-y-2.5 sm:space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleExitWithSave}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>All Quizzes</span>
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                {isMistakeDrill ? `Mistake Drill — ${quiz.title}` : quiz.title}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isMistakeDrill
                  ? 'Targeted practice on missed questions'
                  : `Quiz ${quiz.quizNumber} · ${quiz.difficultyTier}`}
              </p>
            </div>
          </div>

          {/* Segmented View Mode Toggle */}
          <div
            role="group"
            aria-label="Quiz view layout"
            className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800 shrink-0"
          >
            <button
              type="button"
              onClick={() => setLayoutMode('focus')}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                layoutMode === 'focus'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              <span>One by One</span>
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('list')}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                layoutMode === 'list'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" aria-hidden="true" />
              <span>All ({totalQuestions})</span>
            </button>
          </div>
        </div>

        {/* Live Progress Bar & Tabular Metrics */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {formatDuration(secondsElapsed)}
              </span>
              <span className="text-slate-600 dark:text-slate-300">
                Answered {stats.answered}/{totalQuestions}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{stats.correct} Correct</span>
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400">
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{stats.wrong} Wrong</span>
              </span>
            </div>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-200 dark:bg-indigo-400"
              style={{ width: `${stats.progressPct}%` }}
            />
          </div>
        </div>

        {/* Question Palette Navigator (single-row horizontal scroll on mobile so active question stays above fold) */}
        <nav
          aria-label="Question navigator"
          className="flex flex-nowrap overflow-x-auto sm:flex-wrap items-center gap-1.5 pt-2 pb-0.5 no-scrollbar border-t border-slate-100 dark:border-slate-800"
        >
          {quiz.questions.map((q, idx) => {
            const chosen = answers[q.id];
            const isAnswered = typeof chosen === 'number';
            const isCorrect = isAnswered && chosen === q.correctIndex;
            const isWrong = isAnswered && chosen !== q.correctIndex;
            const isCurrent = layoutMode === 'focus' && idx === currentIndex;
            const isFlagged = flaggedIds.includes(q.id);

            let cellClasses =
              'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
            if (isCorrect) {
              cellClasses =
                'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300';
            } else if (isWrong) {
              cellClasses =
                'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-300';
            }

            return (
              <button
                key={q.id}
                type="button"
                onClick={() => handleJumpTo(idx)}
                aria-label={`Question ${idx + 1}${
                  isCorrect ? ', correct' : isWrong ? ', incorrect' : ', unanswered'
                }${isFlagged ? ', flagged' : ''}`}
                aria-current={isCurrent ? 'step' : undefined}
                className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border font-mono-num text-xs font-semibold transition-colors ${cellClasses} ${
                  isCurrent
                    ? 'ring-2 ring-indigo-600 ring-offset-1 dark:ring-indigo-400 dark:ring-offset-slate-900'
                    : ''
                }`}
              >
                {idx + 1}
                {isFlagged && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-amber-500 ring-1 ring-white dark:ring-slate-900"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Active Question(s) */}
      {layoutMode === 'focus' ? (
        quiz.questions[currentIndex] &&
        renderQuestionCard(quiz.questions[currentIndex], currentIndex)
      ) : (
        <div className="space-y-4">
          {quiz.questions.map((q, idx) => renderQuestionCard(q, idx))}
        </div>
      )}

      {/* Inline Unanswered Warning Confirmation */}
      {confirmUnanswered && stats.remaining > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 sm:p-4 dark:border-amber-800 dark:bg-amber-950/35 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-xs sm:text-sm text-amber-950 dark:text-amber-100">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" aria-hidden="true" />
            <p>
              <span className="font-semibold">
                {stats.remaining} {stats.remaining === 1 ? 'question is' : 'questions are'} still unanswered.
              </span>{' '}
              Unanswered questions will be marked as skipped in your review analysis.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmUnanswered(false)}
              className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-50 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200 whitespace-nowrap shrink-0"
            >
              Keep Answering
            </button>
            <button
              type="button"
              onClick={() =>
                onSubmit({
                  answers,
                  flaggedIds,
                  durationSeconds: secondsElapsed,
                })
              }
              className="inline-flex min-h-[36px] items-center justify-center rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 dark:bg-amber-500 dark:text-slate-950 whitespace-nowrap shrink-0"
            >
              Submit Anyway
            </button>
          </div>
        </div>
      )}

      {/* Submit Action Footer */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70">
        <div className="text-xs text-slate-600 dark:text-slate-400 space-y-0.5">
          <p>
            {stats.remaining === 0
              ? 'All questions answered. Submit to unlock your full performance analysis.'
              : `Submit anytime to view total score, accuracy, and topic-wise analysis.`}
          </p>
          {layoutMode === 'focus' && (
            <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-500">
              Shortcuts: A–D or 1–4 to answer · ← / → to navigate · F to flag
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={handleRequestSubmit}
          disabled={stats.answered === 0}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          <span>
            {isMistakeDrill
              ? `Finish Drill (${stats.answered}/${totalQuestions})`
              : `Submit Quiz (${stats.answered}/${totalQuestions})`}
          </span>
        </button>
      </div>
    </section>
  );
}
