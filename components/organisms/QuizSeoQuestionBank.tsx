import React from 'react';
import { ArrowUp, CheckCircle2, ChevronDown } from 'lucide-react';
import { MathFormula } from '@/components/atoms/MathFormula';
import { RichAcademicText } from '@/components/atoms/RichAcademicText';
import { ContentBlockRenderer } from '@/components/organisms/ContentBlockRenderer';
import { buildNormalizedQuizzes } from '@/lib/quiz/analytics';
import type { QuizQuestion, QuizSetDTO } from '@/lib/types/curriculum';

interface QuizSeoQuestionBankProps {
  chapterTitle: string;
  quizSets: QuizSetDTO[];
  questions: QuizQuestion[];
}

export function extractQuizTocItems(
  chapterTitle: string,
  quizSets: QuizSetDTO[],
  questions: QuizQuestion[],
): Array<{ id: string; label: string }> {
  const quizzes = buildNormalizedQuizzes(quizSets, questions, chapterTitle);
  if (quizzes.length === 0) return [];
  return [
    { id: 'quiz-launcher', label: 'Interactive Quizzes' },
    ...quizzes.map((qz) => ({
      id: `quiz-bank-${qz.quizId}`,
      label: `Quiz ${qz.quizNumber}: ${qz.title}`,
    })),
  ];
}

/**
 * 100% Server-Rendered, Zero-JS Flattened MCQ Question Bank.
 * Emits all chapter quizzes, question prompts, stimulus diagrams, options,
 * verified answers, and explanations synchronously on SSR byte 1 for full
 * search/AI crawlability while keeping interactive quiz play cleanly above.
 */
export function QuizSeoQuestionBank({
  chapterTitle,
  quizSets,
  questions,
}: QuizSeoQuestionBankProps) {
  const quizzes = buildNormalizedQuizzes(quizSets, questions, chapterTitle);
  if (quizzes.length === 0) return null;

  const quizzesWithOffsets = quizzes.map((qz, idx) => ({
    quiz: qz,
    startOffset: quizzes
      .slice(0, idx)
      .reduce((sum, prev) => sum + prev.questions.length, 0),
  }));

  return (
    <section
      aria-label={`Complete ${chapterTitle} MCQ Question Bank`}
      className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-5 sm:space-y-6"
    >
      <div className="space-y-1">
        <h2 className="font-display reader-h2 font-semibold text-slate-900 dark:text-white">
          Complete {chapterTitle} MCQ Bank ({questions.length} Questions with Answers)
        </h2>
        <p className="reader-sub text-slate-600 dark:text-slate-400">
          Browse all chapter multiple-choice questions and verified explanations below, or start an
          interactive timed quiz above.
        </p>
      </div>

      <div className="space-y-6 sm:space-y-7">
        {quizzesWithOffsets.map(({ quiz: qz, startOffset }) => (
          <section
            key={qz.quizId}
            id={`quiz-bank-${qz.quizId}`}
            className="scroll-mt-24 space-y-2.5 sm:space-y-3"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="font-display reader-h3 font-semibold text-slate-900 dark:text-white">
                  Quiz {qz.quizNumber}: {qz.title}
                </h3>
                <p className="mt-0.5 reader-meta text-slate-500 dark:text-slate-400 font-mono-num">
                  <span className="font-sans">{qz.difficultyTier}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{qz.questions.length} Questions</span>
                  {qz.focusTopics.length > 0 && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="font-sans">{qz.focusTopics.slice(0, 4).join(', ')}</span>
                    </>
                  )}
                </p>
              </div>

              <a
                href="#quiz-launcher"
                className="inline-flex items-center gap-1 reader-meta font-semibold text-indigo-700 hover:underline dark:text-indigo-300 whitespace-nowrap shrink-0"
              >
                <ArrowUp className="h-3 w-3" aria-hidden="true" />
                <span>Attempt Interactive</span>
              </a>
            </div>

            <ol className="space-y-2.5 sm:space-y-3.5">
              {qz.questions.map((q, qIdx) => {
                const qNum = startOffset + qIdx + 1;
                const correctLetter = String.fromCharCode(65 + q.correctIndex);

                return (
                  <li
                    key={q.id}
                    id={`mcq-${q.id}`}
                    className="scroll-mt-24 rounded-xl border border-slate-200/90 bg-white px-2.5 py-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900/70 min-w-0"
                  >
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 reader-meta text-slate-500 dark:text-slate-400 font-mono-num">
                      <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                        Q{qNum}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans">{qz.difficultyTier}</span>
                      {q.conceptTag && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-sans">{q.conceptTag}</span>
                        </>
                      )}
                      {q.bloomLevel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-sans">{q.bloomLevel}</span>
                        </>
                      )}
                    </div>

                    {q.stimulusBlocks && q.stimulusBlocks.length > 0 && (
                      <div className="mt-2.5">
                        <ContentBlockRenderer blocks={q.stimulusBlocks} nested />
                      </div>
                    )}

                    <div className="mt-2 font-display reader-q font-semibold text-slate-900 dark:text-slate-100">
                      <RichAcademicText text={q.prompt} asBlock />
                    </div>

                    {q.latex && (
                      <div className="mt-2.5 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-950/60 overflow-x-auto">
                        <MathFormula latex={q.latex} displayMode />
                      </div>
                    )}

                    <ol className="mt-2.5 grid grid-cols-1 gap-1.5 sm:gap-2 sm:grid-cols-2">
                      {q.options.map((opt, optIdx) => (
                        <li
                          key={optIdx}
                          className="flex items-start gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-2 reader-sub text-slate-700 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-300 min-w-0"
                        >
                          <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                            ({String.fromCharCode(65 + optIdx)})
                          </span>
                          <span className="min-w-0 overflow-x-auto">
                            <RichAcademicText text={opt} />
                          </span>
                        </li>
                      ))}
                    </ol>

                    <details className="group mt-2.5 rounded-lg border border-emerald-200/80 bg-emerald-50/45 px-2.5 py-2 sm:px-3 dark:border-emerald-900/60 dark:bg-emerald-950/25">
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 reader-meta font-semibold text-emerald-800 dark:text-emerald-300 select-none [&::-webkit-details-marker]:hidden">
                        <span>Show Answer &amp; Explanation</span>
                        <ChevronDown
                          className="h-4 w-4 text-emerald-600/80 transition-transform duration-150 group-open:rotate-180 dark:text-emerald-400"
                          aria-hidden="true"
                        />
                      </summary>
                      <div className="mt-2 space-y-1.5 border-t border-emerald-200/60 pt-2 reader-sub text-slate-700 dark:border-emerald-900/50 dark:text-slate-200">
                        <p className="inline-flex flex-wrap items-baseline gap-1 font-semibold text-emerald-800 dark:text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 translate-y-0.5" aria-hidden="true" />
                          <span>
                            Correct Answer: ({correctLetter}){' '}
                            <RichAcademicText text={q.options[q.correctIndex] ?? ''} />
                          </span>
                        </p>
                        <RichAcademicText text={q.explanation} asBlock />
                      </div>
                    </details>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </section>
  );
}
