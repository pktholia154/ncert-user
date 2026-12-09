'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { QuizHubCard } from '@/components/molecules/QuizHubCard';
import { QuizActiveRunner } from '@/components/organisms/QuizActiveRunner';
import { QuizReviewDashboard } from '@/components/organisms/QuizReviewDashboard';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import {
  analyzeQuizAttempt,
  buildNormalizedQuizzes,
  type CompletedQuizSnapshot,
  type NormalizedQuiz,
  type QuizSessionDraft,
} from '@/lib/quiz/analytics';
import {
  clearQuizDraft,
  loadChapterQuizStore,
  saveCompletedQuizSnapshot,
  saveQuizDraft,
  type ChapterQuizStore,
} from '@/lib/quiz/storage';
import type { QuizQuestion, QuizSetDTO, QuizTierId } from '@/lib/types/curriculum';

interface QuizRunnerProps {
  chapterKey: string;
  chapterTitle: string;
  quizSets?: QuizSetDTO[];
  questions: QuizQuestion[];
  notesHref?: string;
  solutionsHref?: string;
}

type RunnerMode =
  | { view: 'hub' }
  | { view: 'attempt'; quizId: string; sessionNonce: number }
  | { view: 'review'; quizId: string }
  | { view: 'drill'; quizId: string; questionIds: string[]; sessionNonce: number };

const TIER_LABELS: Record<QuizTierId | 'all', string> = {
  all: 'All Quizzes',
  foundation: 'Foundation',
  board: 'Board',
  competitive: 'Competitive',
};

export function QuizRunner({
  chapterKey,
  chapterTitle,
  quizSets = [],
  questions,
  notesHref,
  solutionsHref,
}: QuizRunnerProps) {
  const searchParams = useSearchParams();
  const initialTierParam = searchParams.get('tier');
  const initialQuizParam = searchParams.get('quiz');

  const quizzes = useMemo(
    () => buildNormalizedQuizzes(quizSets, questions, chapterTitle),
    [quizSets, questions, chapterTitle],
  );

  const [tierFilter, setTierFilter] = useState<QuizTierId | 'all'>(() =>
    initialTierParam === 'foundation' ||
    initialTierParam === 'board' ||
    initialTierParam === 'competitive'
      ? initialTierParam
      : 'all',
  );

  const [mode, setMode] = useState<RunnerMode>(() => {
    if (initialQuizParam && quizzes.some((q) => q.quizId === initialQuizParam)) {
      return { view: 'attempt', quizId: initialQuizParam, sessionNonce: 1 };
    }
    return { view: 'hub' };
  });

  const [store, setStore] = useState<ChapterQuizStore>({ drafts: {}, history: {} });
  const [savedNoticeQuizId, setSavedNoticeQuizId] = useState<string | null>(null);
  const [drillBanner, setDrillBanner] = useState<{
    quizId: string;
    fixed: number;
    total: number;
  } | null>(null);

  const { recordQuizAttempt } = useStudyApp();

  // Hydrate per-quiz drafts & completed review snapshots after mount (zero SSR mismatch)
  useEffect(() => {
    let active = true;
    const loaded = loadChapterQuizStore(chapterKey);
    queueMicrotask(() => {
      if (active) setStore(loaded);
    });
    return () => {
      active = false;
    };
  }, [chapterKey]);

  const availableTiers = useMemo(() => {
    const set = new Set<QuizTierId>();
    for (const qz of quizzes) set.add(qz.mappedTier);
    return Array.from(set);
  }, [quizzes]);

  const visibleQuizzes = useMemo(() => {
    if (tierFilter === 'all') return quizzes;
    return quizzes.filter((qz) => qz.mappedTier === tierFilter);
  }, [quizzes, tierFilter]);

  // Chapter-level summary metrics across all individual quizzes
  const hubStats = useMemo(() => {
    let completedQuizzes = 0;
    let totalBestAccuracy = 0;
    for (const qz of quizzes) {
      const h = store.history[qz.quizId];
      if (h && h.length > 0) {
        completedQuizzes += 1;
        totalBestAccuracy += Math.max(...h.map((item) => item.accuracyPercent));
      }
    }
    const avgBestAccuracy =
      completedQuizzes > 0 ? Math.round(totalBestAccuracy / completedQuizzes) : null;
    return {
      totalQuizzes: quizzes.length,
      completedQuizzes,
      totalQuestions: questions.length,
      avgBestAccuracy,
    };
  }, [questions.length, quizzes, store.history]);

  const scrollToTopOfQuiz = () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleStartQuiz = useCallback((quizId: string) => {
    setDrillBanner(null);
    setMode({ view: 'attempt', quizId, sessionNonce: Date.now() });
    scrollToTopOfQuiz();
  }, []);

  const handleResumeQuiz = useCallback((quizId: string) => {
    setDrillBanner(null);
    setMode({ view: 'attempt', quizId, sessionNonce: Date.now() });
    scrollToTopOfQuiz();
  }, []);

  const handleRestartQuiz = useCallback(
    (quizId: string) => {
      const updated = clearQuizDraft(chapterKey, quizId);
      setStore(updated);
      setDrillBanner(null);
      setMode({ view: 'attempt', quizId, sessionNonce: Date.now() });
      scrollToTopOfQuiz();
    },
    [chapterKey],
  );

  const handleOpenReview = useCallback((quizId: string) => {
    setDrillBanner(null);
    setMode({ view: 'review', quizId });
    scrollToTopOfQuiz();
  }, []);

  const handleDraftChange = useCallback(
    (draft: QuizSessionDraft) => {
      const updated = saveQuizDraft(chapterKey, draft);
      setStore(updated);
    },
    [chapterKey],
  );

  const handleSubmitFullQuiz = useCallback(
    async (
      quiz: NormalizedQuiz,
      payload: {
        answers: Record<string, number>;
        flaggedIds: string[];
        durationSeconds: number;
      },
    ) => {
      const report = analyzeQuizAttempt(quiz, payload.answers, payload.durationSeconds);
      const attemptId = `att_${Date.now()}_${Math.floor(Math.random() * 9999)}`;
      const snapshot: CompletedQuizSnapshot = {
        attemptId,
        quizId: quiz.quizId,
        quizTitle: quiz.title,
        tier: quiz.mappedTier,
        answers: payload.answers,
        flaggedIds: payload.flaggedIds,
        score: report.score,
        wrongCount: report.wrongCount,
        skippedCount: report.skippedCount,
        total: report.total,
        accuracyPercent: report.accuracyPercent,
        attemptedAccuracyPercent: report.attemptedAccuracyPercent,
        durationSeconds: report.durationSeconds,
        completedAtIso: new Date().toISOString(),
      };

      const updated = saveCompletedQuizSnapshot(chapterKey, snapshot);
      setStore(updated);
      setSavedNoticeQuizId(quiz.quizId);
      setDrillBanner(null);
      setMode({ view: 'review', quizId: quiz.quizId });
      scrollToTopOfQuiz();

      await recordQuizAttempt({
        chapterKey,
        chapterTitle,
        quizId: quiz.quizId,
        quizTitle: quiz.title,
        tier: quiz.mappedTier,
        score: report.score,
        total: report.total,
        wrongCount: report.wrongCount,
        skippedCount: report.skippedCount,
        durationSeconds: report.durationSeconds,
        accuracyPercent: report.accuracyPercent,
      });
    },
    [chapterKey, chapterTitle, recordQuizAttempt],
  );

  const handlePracticeMistakes = useCallback((quizId: string, questionIds: string[]) => {
    setDrillBanner(null);
    setMode({ view: 'drill', quizId, questionIds, sessionNonce: Date.now() });
    scrollToTopOfQuiz();
  }, []);

  if (quizzes.length === 0) {
    return (
      <section className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        No published MCQ quiz sets are available for this chapter yet.
      </section>
    );
  }

  // 1. Active Quiz Attempt View
  if (mode.view === 'attempt') {
    const activeQuiz = quizzes.find((q) => q.quizId === mode.quizId) ?? quizzes[0];
    return (
      <QuizActiveRunner
        key={`${activeQuiz.quizId}-${mode.sessionNonce}`}
        quiz={activeQuiz}
        initialDraft={store.drafts[activeQuiz.quizId]}
        onDraftChange={handleDraftChange}
        onSubmit={(payload) => void handleSubmitFullQuiz(activeQuiz, payload)}
        onExit={() => {
          setMode({ view: 'hub' });
          scrollToTopOfQuiz();
        }}
      />
    );
  }

  // 2. Targeted Mistake Drill View (Practice Missed Questions Only)
  if (mode.view === 'drill') {
    const baseQuiz = quizzes.find((q) => q.quizId === mode.quizId) ?? quizzes[0];
    const drillQuestions = baseQuiz.questions.filter((q) => mode.questionIds.includes(q.id));
    const drillQuiz: NormalizedQuiz = {
      ...baseQuiz,
      questions: drillQuestions.length > 0 ? drillQuestions : baseQuiz.questions,
    };

    return (
      <QuizActiveRunner
        key={`drill-${baseQuiz.quizId}-${mode.sessionNonce}`}
        quiz={drillQuiz}
        isMistakeDrill
        onDraftChange={() => {}}
        onSubmit={(payload) => {
          const report = analyzeQuizAttempt(drillQuiz, payload.answers, payload.durationSeconds);
          setDrillBanner({
            quizId: baseQuiz.quizId,
            fixed: report.correctCount,
            total: report.total,
          });
          setMode({ view: 'review', quizId: baseQuiz.quizId });
          scrollToTopOfQuiz();
        }}
        onExit={() => {
          setMode({ view: 'review', quizId: baseQuiz.quizId });
          scrollToTopOfQuiz();
        }}
      />
    );
  }

  // 3. Dedicated Quiz Review & Analysis View
  if (mode.view === 'review') {
    const activeIdx = quizzes.findIndex((q) => q.quizId === mode.quizId);
    const activeQuiz = activeIdx >= 0 ? quizzes[activeIdx] : quizzes[0];
    const nextQuiz =
      activeIdx >= 0 && activeIdx < quizzes.length - 1 ? quizzes[activeIdx + 1] : null;
    const quizHistory = store.history[activeQuiz.quizId] ?? [];

    return (
      <div className="space-y-4">
        {drillBanner && drillBanner.quizId === activeQuiz.quizId && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50/75 p-3.5 sm:p-4 dark:border-emerald-800/70 dark:bg-emerald-950/35 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-emerald-950 dark:text-emerald-100">
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <p>
                <span className="font-semibold">Mistake Drill Complete:</span> You got{' '}
                <span className="font-mono-num font-bold">
                  {drillBanner.fixed}/{drillBanner.total}
                </span>{' '}
                missed questions right. Ready to retake the full quiz for a new high score?
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleRestartQuiz(activeQuiz.quizId)}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 whitespace-nowrap shrink-0"
            >
              Retake Full Quiz
            </button>
          </div>
        )}

        <QuizReviewDashboard
          quiz={activeQuiz}
          history={quizHistory}
          nextQuiz={nextQuiz}
          notesHref={notesHref}
          solutionsHref={solutionsHref}
          savedToCloudNotice={savedNoticeQuizId === activeQuiz.quizId}
          onBackToHub={() => {
            setMode({ view: 'hub' });
            scrollToTopOfQuiz();
          }}
          onRetakeFull={handleRestartQuiz}
          onPracticeMistakes={handlePracticeMistakes}
          onStartNextQuiz={handleStartQuiz}
        />
      </div>
    );
  }

  // 4. Default View: Chapter Quiz Hub (Separately Attemptable Quizzes)
  return (
    <section aria-label="Chapter Quizzes Hub" className="space-y-4 sm:space-y-5">
      {/* Chapter Quiz Overview Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/75 space-y-4">
        <div>
          <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
            {chapterTitle} — Practice Quizzes
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Attempt each quiz independently with immediate right/wrong feedback, then submit to
            review your score, accuracy, and topic-wise analysis.
          </p>
        </div>

        {/* Clean 3-Stat Chapter KPI Row */}
        <dl className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div>
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Completed
            </dt>
            <dd className="mt-0.5 font-mono-num text-base sm:text-xl font-bold text-slate-900 dark:text-white">
              {hubStats.completedQuizzes}/{hubStats.totalQuizzes}
            </dd>
          </div>

          <div>
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Total MCQs
            </dt>
            <dd className="mt-0.5 font-mono-num text-base sm:text-xl font-bold text-slate-900 dark:text-white">
              {hubStats.totalQuestions}
            </dd>
          </div>

          <div>
            <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Best Average
            </dt>
            <dd className="mt-0.5 font-mono-num text-base sm:text-xl font-bold text-emerald-700 dark:text-emerald-400">
              {hubStats.avgBestAccuracy !== null ? `${hubStats.avgBestAccuracy}%` : '—'}
            </dd>
          </div>
        </dl>

        {/* Difficulty Tier Filter Controls (shown only when >1 difficulty tier exists) */}
        {availableTiers.length > 1 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            <div
              role="tablist"
              aria-label="Filter quizzes by difficulty tier"
              className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-lg bg-slate-100 p-1 dark:bg-slate-800 sm:inline-flex"
            >
              {(['all', ...availableTiers] as const).map((tier) => {
                const count =
                  tier === 'all'
                    ? quizzes.length
                    : quizzes.filter((qz) => qz.mappedTier === tier).length;
                const selected = tierFilter === tier;
                return (
                  <button
                    key={tier}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setTierFilter(tier)}
                    className={`min-h-[32px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selected
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {TIER_LABELS[tier]} ({count})
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Individual Quiz Cards */}
      <div className="space-y-3.5">
        {visibleQuizzes.map((qz) => (
          <QuizHubCard
            key={qz.quizId}
            quiz={qz}
            draft={store.drafts[qz.quizId]}
            history={store.history[qz.quizId] ?? []}
            onStart={handleStartQuiz}
            onResume={handleResumeQuiz}
            onRestart={handleRestartQuiz}
            onReview={handleOpenReview}
          />
        ))}
      </div>
    </section>
  );
}
