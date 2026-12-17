'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { QuizHubCard, type CloudQuizSummary } from '@/components/molecules/QuizHubCard';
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
  clearLegacyQuizStorage,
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
  seoBankElementId?: string;
  children?: React.ReactNode;
}

type RunnerMode =
  | { view: 'hub' }
  | { view: 'attempt'; quizId: string; sessionNonce: number }
  | { view: 'review'; quizId: string }
  | { view: 'drill'; quizId: string; questionIds: string[]; sessionNonce: number };

const TIER_LABELS: Record<QuizTierId | 'all', string> = {
  all: 'All',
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
  seoBankElementId,
  children,
}: QuizRunnerProps) {
  const quizzes = useMemo(
    () => buildNormalizedQuizzes(quizSets, questions, chapterTitle),
    [quizSets, questions, chapterTitle],
  );

  const [tierFilter, setTierFilter] = useState<QuizTierId | 'all'>('all');
  const [mode, setMode] = useState<RunnerMode>({ view: 'hub' });

  const [store, setStore] = useState<ChapterQuizStore>({ drafts: {}, history: {} });
  const [savedNoticeQuizId, setSavedNoticeQuizId] = useState<string | null>(null);
  const [drillBanner, setDrillBanner] = useState<{
    quizId: string;
    fixed: number;
    total: number;
  } | null>(null);

  const { user, quizAttempts, recordQuizAttempt, promptSignInForQuizSave } = useStudyApp();
  const uid = user?.uid ?? null;
  const prevUidRef = useRef<string | null>(null);
  const sessionSnapshotsRef = useRef<Record<string, CompletedQuizSnapshot>>({});

  const quizIdsKey = quizzes.map((q) => q.quizId).join('|');

  // Hydrate uid-scoped per-quiz drafts/history (never read anonymous local storage) and optional query params after mount
  useEffect(() => {
    let active = true;
    clearLegacyQuizStorage();
    const prevUid = prevUidRef.current;
    prevUidRef.current = uid;

    let loaded: ChapterQuizStore;
    let savedPendingQuizId: string | null = null;
    if (uid) {
      loaded = loadChapterQuizStore(chapterKey, uid);
      // If visitor just finished a quiz and signed in to save it, persist their session snapshot cleanly
      const pendingSnaps = Object.values(sessionSnapshotsRef.current);
      if (pendingSnaps.length > 0) {
        for (const snap of pendingSnaps) {
          loaded = saveCompletedQuizSnapshot(chapterKey, snap, uid);
          savedPendingQuizId = snap.quizId;
        }
        sessionSnapshotsRef.current = {};
      }
    } else {
      loaded = { drafts: {}, history: {} };
      if (prevUid) {
        // Explicit sign-out: clear session snapshots so no previous user's review leaks
        sessionSnapshotsRef.current = {};
      }
    }

    const params = new URLSearchParams(window.location.search);
    const tierParam = params.get('tier');
    const quizParam = params.get('quiz');
    const validQuizIds = quizIdsKey ? quizIdsKey.split('|') : [];

    queueMicrotask(() => {
      if (!active) return;
      setStore(loaded);
      if (!uid && prevUid) {
        setSavedNoticeQuizId(null);
        setMode((current) => (current.view === 'review' ? { view: 'hub' } : current));
      } else if (uid && savedPendingQuizId) {
        setSavedNoticeQuizId(savedPendingQuizId);
      }
      if (
        tierParam === 'foundation' ||
        tierParam === 'board' ||
        tierParam === 'competitive'
      ) {
        setTierFilter(tierParam);
      }
      if (quizParam && validQuizIds.includes(quizParam)) {
        setMode({ view: 'attempt', quizId: quizParam, sessionNonce: 1 });
      }
    });
    return () => {
      active = false;
    };
  }, [chapterKey, quizIdsKey, uid]);

  // Hide the sibling SSR question bank only while the student is actively taking or reviewing a quiz
  useEffect(() => {
    if (!seoBankElementId || typeof document === 'undefined') return;
    const bankEl = document.getElementById(seoBankElementId);
    if (!bankEl) return;
    const shouldHide = mode.view !== 'hub';
    bankEl.hidden = shouldHide;
    return () => {
      bankEl.hidden = false;
    };
  }, [mode.view, seoBankElementId]);

  const availableTiers = useMemo(() => {
    const set = new Set<QuizTierId>();
    for (const qz of quizzes) set.add(qz.mappedTier);
    return Array.from(set);
  }, [quizzes]);

  const visibleQuizzes = useMemo(() => {
    if (tierFilter === 'all') return quizzes;
    return quizzes.filter((qz) => qz.mappedTier === tierFilter);
  }, [quizzes, tierFilter]);

  // Cloud-synced attempt summaries by quizId for this chapter (enables cross-device progress visibility)
  const cloudSummaryByQuizId = useMemo(() => {
    const map: Record<string, CloudQuizSummary> = {};
    if (!uid) return map;
    const chapterAttempts = quizAttempts.filter((a) => a.chapterKey === chapterKey);
    for (const qz of quizzes) {
      const matching = chapterAttempts.filter(
        (a) =>
          (a.quizId && a.quizId === qz.quizId) ||
          (!a.quizId && a.quizTitle && a.quizTitle === qz.title),
      );
      if (matching.length === 0) continue;
      const latest = matching[0];
      const bestAccuracy = Math.max(...matching.map((m) => m.accuracyPercent));
      map[qz.quizId] = {
        latestScore: latest.score,
        total: latest.total,
        latestAccuracy: latest.accuracyPercent,
        bestAccuracy,
        durationSeconds: latest.durationSeconds,
        attemptsCount: matching.length,
      };
    }
    return map;
  }, [chapterKey, quizAttempts, quizzes, uid]);

  // Chapter-level summary metrics across all individual quizzes (merged local + cloud for signed-in users)
  const hubStats = useMemo(() => {
    let completedQuizzes = 0;
    let totalBestAccuracy = 0;
    for (const qz of quizzes) {
      const localHistory = store.history[qz.quizId];
      const cloudSummary = cloudSummaryByQuizId[qz.quizId];
      const localBest =
        localHistory && localHistory.length > 0
          ? Math.max(...localHistory.map((item) => item.accuracyPercent))
          : null;
      const cloudBest = cloudSummary ? cloudSummary.bestAccuracy : null;
      if (localBest !== null || cloudBest !== null) {
        completedQuizzes += 1;
        totalBestAccuracy += Math.max(localBest ?? 0, cloudBest ?? 0);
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
  }, [cloudSummaryByQuizId, questions.length, quizzes, store.history]);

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
      if (uid) {
        const updated = clearQuizDraft(chapterKey, quizId, uid);
        setStore(updated);
      } else {
        setStore((prev) => {
          const nextDrafts = { ...prev.drafts };
          delete nextDrafts[quizId];
          return { ...prev, drafts: nextDrafts };
        });
      }
      setDrillBanner(null);
      setMode({ view: 'attempt', quizId, sessionNonce: Date.now() });
      scrollToTopOfQuiz();
    },
    [chapterKey, uid],
  );

  const handleOpenReview = useCallback((quizId: string) => {
    setDrillBanner(null);
    setMode({ view: 'review', quizId });
    scrollToTopOfQuiz();
  }, []);

  const handleDraftChange = useCallback(
    (draft: QuizSessionDraft) => {
      if (uid) {
        const updated = saveQuizDraft(chapterKey, draft, uid);
        setStore(updated);
      } else {
        setStore((prev) => ({
          ...prev,
          drafts: {
            ...prev.drafts,
            [draft.quizId]: draft,
          },
        }));
      }
    },
    [chapterKey, uid],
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

      if (uid) {
        const updated = saveCompletedQuizSnapshot(chapterKey, snapshot, uid);
        setStore(updated);
        setSavedNoticeQuizId(quiz.quizId);
      } else {
        sessionSnapshotsRef.current[quiz.quizId] = snapshot;
        setStore((prev) => {
          const nextDrafts = { ...prev.drafts };
          delete nextDrafts[quiz.quizId];
          const prevHistory = prev.history[quiz.quizId] ?? [];
          return {
            drafts: nextDrafts,
            history: {
              ...prev.history,
              [quiz.quizId]: [snapshot, ...prevHistory].slice(0, 10),
            },
          };
        });
        setSavedNoticeQuizId(null);
      }
      setDrillBanner(null);
      setMode({ view: 'review', quizId: quiz.quizId });
      scrollToTopOfQuiz();

      if (uid) {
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
      }
    },
    [chapterKey, chapterTitle, recordQuizAttempt, uid],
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
          savedToCloudNotice={Boolean(uid && savedNoticeQuizId === activeQuiz.quizId)}
          isSignedIn={Boolean(uid)}
          onSignInToSave={
            !uid && quizHistory[0]
              ? () => {
                  const latest = quizHistory[0];
                  promptSignInForQuizSave({
                    chapterKey,
                    chapterTitle,
                    quizId: activeQuiz.quizId,
                    quizTitle: activeQuiz.title,
                    tier: activeQuiz.mappedTier,
                    score: latest.score,
                    total: latest.total,
                    wrongCount: latest.wrongCount,
                    skippedCount: latest.skippedCount,
                    durationSeconds: latest.durationSeconds,
                    accuracyPercent: latest.accuracyPercent,
                  });
                }
              : undefined
          }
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

  // 4. Default View: Compact Interactive Quiz Launcher + Full SSR Flattened MCQ Bank Below
  return (
    <div className="space-y-6">
      <section
        id="quiz-launcher"
        aria-label="Interactive Chapter Quizzes"
        className="scroll-mt-24 space-y-2.5"
      >
        {/* Compact Header & Inline Stats + Optional Tier Filter */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-display reader-h2 font-semibold text-slate-900 dark:text-white">
              Interactive Practice Quizzes
            </h2>
            <p className="reader-meta text-slate-500 dark:text-slate-400 font-mono-num">
              {hubStats.totalQuizzes} {hubStats.totalQuizzes === 1 ? 'Quiz' : 'Quizzes'} ·{' '}
              {hubStats.totalQuestions} MCQs · {hubStats.completedQuizzes}/{hubStats.totalQuizzes}{' '}
              Done
              {hubStats.avgBestAccuracy !== null ? ` · Best Avg ${hubStats.avgBestAccuracy}%` : ''}
            </p>
          </div>

          {availableTiers.length > 1 && (
            <div
              role="tablist"
              aria-label="Filter quizzes by difficulty tier"
              className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800 shrink-0"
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
                    className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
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
          )}
        </div>

        {/* Compact Separately Attemptable Quiz Rows */}
        <div className="space-y-2">
          {visibleQuizzes.map((qz) => (
            <QuizHubCard
              key={qz.quizId}
              quiz={qz}
              draft={store.drafts[qz.quizId]}
              history={store.history[qz.quizId] ?? []}
              cloudSummary={cloudSummaryByQuizId[qz.quizId] ?? null}
              onStart={handleStartQuiz}
              onResume={handleResumeQuiz}
              onRestart={handleRestartQuiz}
              onReview={handleOpenReview}
            />
          ))}
        </div>
      </section>

      {/* Server-Rendered Zero-JS Flattened MCQ Question Bank */}
      {children}
    </div>
  );
}
