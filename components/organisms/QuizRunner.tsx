'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  RotateCcw,
  Trophy,
  XCircle,
} from 'lucide-react';
import { MathFormula } from '@/components/atoms/MathFormula';
import { RichAcademicText } from '@/components/atoms/RichAcademicText';
import { ContentBlockRenderer } from '@/components/organisms/ContentBlockRenderer';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import { computeQuizScore } from '@/lib/data/firestore-reader';
import type { QuizQuestion, QuizSetDTO, QuizTierId } from '@/lib/types/curriculum';

interface QuizRunnerProps {
  chapterKey: string;
  chapterTitle: string;
  quizSets?: QuizSetDTO[];
  questions: QuizQuestion[];
}

const TIER_META: Record<
  QuizTierId | 'all',
  { label: string; subtitle: string }
> = {
  all: { label: 'All Tiers', subtitle: 'Full chapter MCQ bank across all difficulty levels' },
  foundation: { label: 'Foundation (Easy)', subtitle: 'Core NCERT recall & foundational understanding' },
  board: { label: 'Board (Moderate)', subtitle: 'CBSE exam-standard concept application MCQs' },
  competitive: { label: 'Competitive (HOTS)', subtitle: 'Higher-order experimental analysis & reasoning' },
};

export function QuizRunner({
  chapterKey,
  chapterTitle,
  quizSets = [],
  questions,
}: QuizRunnerProps) {
  const searchParams = useSearchParams();
  const initialParam = searchParams.get('tier');
  const initialTier: QuizTierId | 'all' =
    initialParam === 'foundation' ||
    initialParam === 'board' ||
    initialParam === 'competitive'
      ? initialParam
      : 'all';

  const [tierOverride, setTierOverride] = useState<QuizTierId | 'all' | null>(null);
  const [selectedQuizId, setSelectedQuizId] = useState<string>('all');
  const activeTier: QuizTierId | 'all' = tierOverride ?? initialTier;
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [savedNotice, setSavedNotice] = useState(false);

  const { recordQuizAttempt } = useStudyApp();

  useEffect(() => {
    if (submitted) return;
    const interval = setInterval(() => {
      setSecondsElapsed((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [submitted, activeTier, selectedQuizId]);

  const filteredQuestions = useMemo(() => {
    let list = questions;
    if (selectedQuizId !== 'all') {
      list = list.filter((q) => q.quizId === selectedQuizId);
    } else if (activeTier !== 'all') {
      list = list.filter((q) => q.tier === activeTier);
    }
    return list;
  }, [questions, activeTier, selectedQuizId]);

  const activeQuizMeta = useMemo(
    () => quizSets.find((s) => s.quizId === selectedQuizId) ?? null,
    [quizSets, selectedQuizId],
  );

  const summary = useMemo(
    () => computeQuizScore(filteredQuestions, selectedAnswers),
    [filteredQuestions, selectedAnswers],
  );

  const handleSelectOption = (questionId: string, optionIdx: number) => {
    if (submitted) return;
    setSelectedAnswers((prev) => ({ ...prev, [questionId]: optionIdx }));
  };

  const handleSwitchTier = (tier: QuizTierId | 'all') => {
    setSelectedQuizId('all');
    setTierOverride(tier);
    setSelectedAnswers({});
    setSubmitted(false);
    setSecondsElapsed(0);
    setSavedNotice(false);
  };

  const handleSelectQuizSet = (quizId: string) => {
    setSelectedQuizId(quizId);
    if (quizId !== 'all') setTierOverride('all');
    setSelectedAnswers({});
    setSubmitted(false);
    setSecondsElapsed(0);
    setSavedNotice(false);
  };

  const handleSubmitQuiz = async () => {
    setSubmitted(true);
    const tierToPersist: QuizTierId =
      activeQuizMeta?.mappedTier ?? (activeTier === 'all' ? 'board' : activeTier);
    await recordQuizAttempt({
      chapterKey,
      chapterTitle: activeQuizMeta ? activeQuizMeta.title : chapterTitle,
      tier: tierToPersist,
      score: summary.score,
      total: summary.total,
      accuracyPercent: summary.accuracyPercent,
    });
    setSavedNotice(true);
  };

  const handleReset = () => {
    setSelectedAnswers({});
    setSubmitted(false);
    setSecondsElapsed(0);
    setSavedNotice(false);
  };

  const formattedTime = `${String(Math.floor(secondsElapsed / 60)).padStart(2, '0')}:${String(
    secondsElapsed % 60,
  ).padStart(2, '0')}`;

  if (questions.length === 0) {
    return (
      <section className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        No published MCQ quiz sets are available for this chapter yet.
      </section>
    );
  }

  return (
    <section aria-label="Interactive MCQ Quiz Runner" className="space-y-6">
      {/* Quiz Tier & Set Selector */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/75 space-y-4">
        <h2 className="font-display text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
          {activeQuizMeta ? activeQuizMeta.title : `${chapterTitle} — ${TIER_META[activeTier].label}`}
        </h2>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div role="tablist" aria-label="Quiz difficulty tiers" className="flex flex-wrap gap-1.5">
            {(['all', 'foundation', 'board', 'competitive'] as const).map((tier) => {
              const count =
                tier === 'all'
                  ? questions.length
                  : questions.filter((q) => q.tier === tier).length;
              const isSelected = selectedQuizId === 'all' && activeTier === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSwitchTier(tier)}
                  className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? 'bg-indigo-600 text-white dark:bg-indigo-500 dark:text-slate-950'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {TIER_META[tier].label} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3.5 text-xs font-mono-num text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              {formattedTime}
            </span>
            <span>
              Answered {summary.answeredCount}/{summary.total}
            </span>
          </div>
        </div>

        {/* Individual Quiz Sets from Firestore `mcq-quiz.quizzes` */}
        {quizSets.length > 0 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2">
              Jump to Published Quiz Set ({quizSets.length} Sets)
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => handleSelectQuizSet('all')}
                className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedQuizId === 'all'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                All Quizzes
              </button>
              {quizSets.map((set) => {
                const isSelected = selectedQuizId === set.quizId;
                return (
                  <button
                    key={set.quizId}
                    type="button"
                    onClick={() => handleSelectQuizSet(set.quizId)}
                    className={`min-h-[34px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    Quiz {set.quizNumber} · {set.difficultyTier} ({set.questionCount})
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <p className="text-xs text-slate-600 dark:text-slate-400">
          {activeQuizMeta ? (
            <>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                {activeQuizMeta.title}
              </span>
              {activeQuizMeta.focusTopics.length > 0 && (
                <span> · Focus: {activeQuizMeta.focusTopics.join(', ')}</span>
              )}
            </>
          ) : (
            TIER_META[activeTier].subtitle
          )}
        </p>
      </div>

      {/* Results Banner After Submission */}
      {submitted && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-800/70 dark:bg-emerald-950/35"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Trophy className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Quiz Complete — {summary.score} / {summary.total} Correct ({summary.accuracyPercent}%)
                </h2>
                <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">
                  Completed in {formattedTime}.{' '}
                  {savedNotice ? 'Attempt recorded in your Study Hub.' : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry Quiz</span>
            </button>
          </div>
        </div>
      )}

      {/* Questions List */}
      <ol className="space-y-5">
        {filteredQuestions.map((q, qIdx) => {
          const chosen = selectedAnswers[q.id];
          const isCorrect = submitted && chosen === q.correctIndex;
          const isWrong = submitted && typeof chosen === 'number' && chosen !== q.correctIndex;

          return (
            <li
              key={q.id}
              className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                  Question {qIdx + 1} of {filteredQuestions.length}
                </span>
                <span>
                  {q.tierLabel || TIER_META[q.tier].label}
                  {q.bloomLevel ? ` · ${q.bloomLevel}` : ''} · {q.conceptTag}
                </span>
              </div>

              {q.stimulusBlocks && q.stimulusBlocks.length > 0 && (
                <div className="mt-3">
                  <ContentBlockRenderer blocks={q.stimulusBlocks} nested />
                </div>
              )}

              <h3 className="mt-3 font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
                <RichAcademicText text={q.prompt} />
              </h3>

              {q.latex && (
                <div className="mt-3 rounded-lg border border-slate-200/80 bg-slate-50 px-4 py-2 dark:border-slate-800 dark:bg-slate-950/60">
                  <MathFormula latex={q.latex} displayMode />
                </div>
              )}

              <div
                className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                role="radiogroup"
                aria-label={`Options for Question ${qIdx + 1}`}
              >
                {q.options.map((opt, optIdx) => {
                  const selected = chosen === optIdx;
                  const showCorrect = submitted && optIdx === q.correctIndex;
                  const showWrong = submitted && selected && optIdx !== q.correctIndex;

                  let buttonClasses =
                    'border-slate-200 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/30';
                  if (showCorrect) {
                    buttonClasses =
                      'border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-100';
                  } else if (showWrong) {
                    buttonClasses =
                      'border-rose-500 bg-rose-50 text-rose-950 dark:border-rose-500 dark:bg-rose-950/50 dark:text-rose-100';
                  } else if (selected) {
                    buttonClasses =
                      'border-indigo-600 bg-indigo-50/80 text-indigo-950 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-100';
                  }

                  return (
                    <button
                      key={optIdx}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={submitted}
                      onClick={() => handleSelectOption(q.id, optIdx)}
                      className={`flex min-h-[46px] items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left text-sm transition-colors ${buttonClasses}`}
                    >
                      <span className="flex items-start gap-3 min-w-0">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-current/25 font-mono-num text-xs font-semibold">
                          {String.fromCharCode(65 + optIdx)}
                        </span>
                        <span className="leading-snug">
                          <RichAcademicText text={opt} />
                        </span>
                      </span>
                      {showCorrect && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          Correct
                        </span>
                      )}
                      {showWrong && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-300 shrink-0">
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          Incorrect
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {submitted && (
                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {isCorrect ? 'Verified Explanation: ' : isWrong ? 'Concept Correction: ' : 'Solution Note: '}
                  </span>
                  <RichAcademicText text={q.explanation} />
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {/* Quiz Action Footer */}
      {!submitted && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Select your answers above and submit to see verified explanations and record your score.
          </p>
          <button
            type="button"
            onClick={handleSubmitQuiz}
            disabled={summary.answeredCount === 0}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
          >
            Submit Answers ({summary.answeredCount}/{summary.total})
          </button>
        </div>
      )}
    </section>
  );
}
