import type { QuizQuestion, QuizSetDTO, QuizTierId } from '@/lib/types/curriculum';

export interface NormalizedQuiz {
  quizId: string;
  quizNumber: number;
  title: string;
  difficultyTier: string;
  mappedTier: QuizTierId;
  focusTopics: string[];
  estimatedMinutes: number;
  questions: QuizQuestion[];
}

export interface QuizSessionDraft {
  quizId: string;
  answers: Record<string, number>;
  flaggedIds: string[];
  secondsElapsed: number;
  currentIndex: number;
  updatedAtIso: string;
}

export interface CompletedQuizSnapshot {
  attemptId: string;
  quizId: string;
  quizTitle: string;
  tier: QuizTierId;
  answers: Record<string, number>;
  flaggedIds: string[];
  score: number;
  wrongCount: number;
  skippedCount: number;
  total: number;
  accuracyPercent: number;
  attemptedAccuracyPercent: number;
  durationSeconds: number;
  completedAtIso: string;
}

export interface BreakdownMetric {
  label: string;
  correct: number;
  wrong: number;
  skipped: number;
  total: number;
  accuracyPercent: number;
}

export interface MasteryBand {
  level: 'mastered' | 'strong' | 'developing' | 'needs-revision';
  label: string;
  summary: string;
  nextAction: string;
}

export interface QuizAnalysisReport {
  total: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  answeredCount: number;
  score: number;
  accuracyPercent: number;
  attemptedAccuracyPercent: number;
  durationSeconds: number;
  avgSecondsPerQuestion: number;
  paceLabel: 'Fast' | 'On Pace' | 'Thorough';
  masteryBand: MasteryBand;
  conceptBreakdown: BreakdownMetric[];
  bloomBreakdown: BreakdownMetric[];
  weakestConcepts: string[];
  strongestConcepts: string[];
}

const TIER_DEFAULT_TITLES: Record<QuizTierId, { title: string; difficulty: string }> = {
  foundation: { title: 'Foundation Practice Quiz', difficulty: 'Easy' },
  board: { title: 'Board Exam Standard Quiz', difficulty: 'Moderate' },
  competitive: { title: 'Competitive & HOTS Quiz', difficulty: 'HOTS' },
};

/**
 * Normalizes Firestore `quizSets` and flat `questions` into a deterministic list
 * of separately attemptable quizzes. Falls back to grouping by difficulty tier
 * if explicit `quizSets` are absent.
 */
export function buildNormalizedQuizzes(
  quizSets: QuizSetDTO[],
  questions: QuizQuestion[],
  chapterTitle: string,
): NormalizedQuiz[] {
  if (questions.length === 0) return [];

  const quizzes: NormalizedQuiz[] = [];
  const assignedIds = new Set<string>();

  if (quizSets.length > 0) {
    const sortedSets = [...quizSets].sort((a, b) => a.quizNumber - b.quizNumber);
    for (const set of sortedSets) {
      const setQuestions = questions.filter((q) => q.quizId === set.quizId);
      if (setQuestions.length === 0) continue;
      for (const q of setQuestions) assignedIds.add(q.id);
      quizzes.push({
        quizId: set.quizId,
        quizNumber: set.quizNumber,
        title: set.title || `Quiz ${set.quizNumber}`,
        difficultyTier: set.difficultyTier || TIER_DEFAULT_TITLES[set.mappedTier].difficulty,
        mappedTier: set.mappedTier,
        focusTopics: set.focusTopics ?? [],
        estimatedMinutes:
          set.estimatedMinutes > 0
            ? set.estimatedMinutes
            : Math.max(5, Math.ceil(setQuestions.length * 1.2)),
        questions: setQuestions,
      });
    }
  }

  // Group any unassigned questions (or all questions when quizSets is empty) by tier
  const unassigned = questions.filter((q) => !assignedIds.has(q.id));
  if (unassigned.length > 0) {
    const tierOrder: QuizTierId[] = ['foundation', 'board', 'competitive'];
    let nextNum = quizzes.length + 1;

    for (const tier of tierOrder) {
      const tierQuestions = unassigned.filter((q) => q.tier === tier);
      if (tierQuestions.length === 0) continue;

      const uniqueTopics = Array.from(
        new Set(tierQuestions.map((q) => q.conceptTag).filter(Boolean)),
      ).slice(0, 4);

      quizzes.push({
        quizId: `tier_${tier}`,
        quizNumber: nextNum,
        title: `${chapterTitle} — ${TIER_DEFAULT_TITLES[tier].title}`,
        difficultyTier: TIER_DEFAULT_TITLES[tier].difficulty,
        mappedTier: tier,
        focusTopics: uniqueTopics,
        estimatedMinutes: Math.max(5, Math.ceil(tierQuestions.length * 1.2)),
        questions: tierQuestions,
      });
      nextNum += 1;
    }
  }

  return quizzes;
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatHumanDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
}

function buildBreakdown(
  questions: QuizQuestion[],
  answers: Record<string, number>,
  keyFn: (q: QuizQuestion) => string | null,
): BreakdownMetric[] {
  const map = new Map<string, { correct: number; wrong: number; skipped: number; total: number }>();

  for (const q of questions) {
    const label = keyFn(q);
    if (!label) continue;
    const entry = map.get(label) ?? { correct: 0, wrong: 0, skipped: 0, total: 0 };
    entry.total += 1;
    const chosen = answers[q.id];
    if (typeof chosen !== 'number') {
      entry.skipped += 1;
    } else if (chosen === q.correctIndex) {
      entry.correct += 1;
    } else {
      entry.wrong += 1;
    }
    map.set(label, entry);
  }

  return Array.from(map.entries())
    .map(([label, stats]) => ({
      label,
      ...stats,
      accuracyPercent: stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0,
    }))
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent || b.total - a.total);
}

/**
 * Deterministic diagnostic engine computing score, accuracy, pace, mastery band,
 * concept-level strengths/weaknesses, and Bloom taxonomy breakdown for a quiz attempt.
 */
export function analyzeQuizAttempt(
  quiz: NormalizedQuiz,
  answers: Record<string, number>,
  durationSeconds: number,
): QuizAnalysisReport {
  const total = quiz.questions.length;
  let correctCount = 0;
  let wrongCount = 0;
  let skippedCount = 0;

  for (const q of quiz.questions) {
    const chosen = answers[q.id];
    if (typeof chosen !== 'number') {
      skippedCount += 1;
    } else if (chosen === q.correctIndex) {
      correctCount += 1;
    } else {
      wrongCount += 1;
    }
  }

  const answeredCount = correctCount + wrongCount;
  const accuracyPercent = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  const attemptedAccuracyPercent =
    answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;

  const safeDuration = Math.max(0, Math.floor(durationSeconds));
  const avgSecondsPerQuestion =
    answeredCount > 0 ? Math.round(safeDuration / answeredCount) : 0;

  const targetSeconds = Math.max(60, quiz.estimatedMinutes * 60);
  let paceLabel: 'Fast' | 'On Pace' | 'Thorough' = 'On Pace';
  if (safeDuration > 0 && safeDuration < targetSeconds * 0.55) {
    paceLabel = 'Fast';
  } else if (safeDuration > targetSeconds * 1.15) {
    paceLabel = 'Thorough';
  }

  const conceptBreakdown = buildBreakdown(
    quiz.questions,
    answers,
    (q) => (q.conceptTag && q.conceptTag.trim() ? q.conceptTag.trim() : null),
  );
  const bloomBreakdown = buildBreakdown(
    quiz.questions,
    answers,
    (q) => (q.bloomLevel && q.bloomLevel.trim() ? q.bloomLevel.trim() : null),
  );

  const weakestConcepts = conceptBreakdown
    .filter((c) => c.accuracyPercent < 70)
    .slice(0, 3)
    .map((c) => c.label);

  const strongestConcepts = [...conceptBreakdown]
    .sort((a, b) => b.accuracyPercent - a.accuracyPercent || b.total - a.total)
    .filter((c) => c.accuracyPercent >= 80)
    .slice(0, 3)
    .map((c) => c.label);

  let masteryBand: MasteryBand;
  if (accuracyPercent >= 90) {
    masteryBand = {
      level: 'mastered',
      label: 'Exam Ready',
      summary:
        wrongCount === 0 && skippedCount === 0
          ? 'Perfect accuracy across every question in this quiz.'
          : 'High command of chapter concepts with minimal slips.',
      nextAction:
        'Move on to the next difficulty quiz or challenge yourself with higher-order questions.',
    };
  } else if (accuracyPercent >= 75) {
    masteryBand = {
      level: 'strong',
      label: 'Strong Grasp',
      summary:
        weakestConcepts.length > 0
          ? `Solid overall score. Polish ${weakestConcepts[0]} to reach 90%+.`
          : 'Consistent accuracy across most concepts in this quiz.',
      nextAction:
        'Practice the missed questions below to close the final gaps before exam day.',
    };
  } else if (accuracyPercent >= 50) {
    masteryBand = {
      level: 'developing',
      label: 'Developing',
      summary:
        weakestConcepts.length > 0
          ? `Good start, but ${weakestConcepts.join(' and ')} need targeted revision.`
          : 'Core ideas are forming, with room to strengthen accuracy.',
      nextAction:
        'Review the explanations for incorrect questions, revisit Revision Notes, and retake this quiz.',
    };
  } else {
    masteryBand = {
      level: 'needs-revision',
      label: 'Needs Revision',
      summary:
        'Several foundational concepts in this quiz were missed or skipped.',
      nextAction:
        'Study the chapter Revision Notes and NCERT Solutions first, then retry this quiz.',
    };
  }

  return {
    total,
    correctCount,
    wrongCount,
    skippedCount,
    answeredCount,
    score: correctCount,
    accuracyPercent,
    attemptedAccuracyPercent,
    durationSeconds: safeDuration,
    avgSecondsPerQuestion,
    paceLabel,
    masteryBand,
    conceptBreakdown,
    bloomBreakdown,
    weakestConcepts,
    strongestConcepts,
  };
}
