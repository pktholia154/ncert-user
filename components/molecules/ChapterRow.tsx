import React from 'react';
import Link from 'next/link';
import { BookOpen, CheckCircle2, FileText, HelpCircle, Sparkles } from 'lucide-react';
import { ChapterActionControls } from '@/components/molecules/ChapterActionControls';
import { buildChapterUrl, resolvePublishedModules } from '@/lib/i18n/languages';
import type { ChapterSummaryDTO } from '@/lib/types/curriculum';

interface ChapterRowProps {
  chapter: ChapterSummaryDTO;
}

export function ChapterRow({ chapter }: ChapterRowProps) {
  const publishedModules = new Set(resolvePublishedModules(chapter.availableModules));
  const overviewHref = buildChapterUrl(
    chapter.classSlug,
    chapter.subjectSlug,
    chapter.chapterSlug,
    'overview',
    chapter.medium,
  );
  const notesHref = buildChapterUrl(
    chapter.classSlug,
    chapter.subjectSlug,
    chapter.chapterSlug,
    'notes',
    chapter.medium,
  );
  const solutionsHref = buildChapterUrl(
    chapter.classSlug,
    chapter.subjectSlug,
    chapter.chapterSlug,
    'solutions',
    chapter.medium,
  );
  const impQsHref = buildChapterUrl(
    chapter.classSlug,
    chapter.subjectSlug,
    chapter.chapterSlug,
    'important-questions',
    chapter.medium,
  );
  const quizHref = buildChapterUrl(
    chapter.classSlug,
    chapter.subjectSlug,
    chapter.chapterSlug,
    'quiz',
    chapter.medium,
  );
  const isHi = chapter.medium === 'hi';

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-2.5 sm:p-3.5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-slate-700">
      <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
        <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg border border-indigo-700/70 bg-gradient-to-br from-indigo-600 to-indigo-700 font-mono-num text-xs sm:text-sm font-bold text-white shadow-xs dark:border-indigo-400/30 dark:from-indigo-500 dark:to-indigo-700">
          {String(chapter.number).padStart(2, '0')}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-sm sm:text-[15px] font-semibold leading-snug text-slate-900 dark:text-slate-100">
            <Link
              href={overviewHref}
              className="hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
            >
              {chapter.title}
            </Link>
          </h3>
          <p className="sr-only">{chapter.shortDescription}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
            <span>
              {isHi ? `अध्याय ${chapter.number}` : `Ch ${chapter.number}`}
            </span>
            <span aria-hidden="true">·</span>
            <span>{chapter.estimatedMinutes} min</span>
            <span aria-hidden="true">·</span>
            <span className="text-indigo-700 dark:text-indigo-300 font-medium">
              {chapter.quizCount} MCQs
            </span>
          </div>
        </div>
        <ChapterActionControls
          chapterKey={chapter.chapterKey}
          title={chapter.title}
          href={overviewHref}
          subjectName={chapter.subjectName}
          className={chapter.className}
          medium={chapter.medium}
          compact
        />
      </div>

      {/* Compact Quick-Access Module Links (strictly published modules) */}
      <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
        {publishedModules.has('overview') && (
          <Link
            href={overviewHref}
            className="inline-flex min-h-[32px] sm:min-h-[34px] items-center gap-1 rounded-lg border-[0.5px] border-solid border-blue-600 bg-slate-50 px-2.5 py-1 text-[11px] sm:text-xs font-medium text-slate-800 transition-colors hover:border-blue-700 hover:bg-indigo-50 hover:text-indigo-800 dark:border-blue-400 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-blue-300 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-200 whitespace-nowrap shrink-0"
          >
            <BookOpen className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span>{isHi ? 'सारांश' : 'Overview'}</span>
          </Link>
        )}

        {publishedModules.has('notes') && (
          <Link
            href={notesHref}
            className="inline-flex min-h-[32px] sm:min-h-[34px] items-center gap-1 rounded-lg border-[0.5px] border-solid border-blue-600 bg-slate-50 px-2.5 py-1 text-[11px] sm:text-xs font-medium text-slate-800 transition-colors hover:border-blue-700 hover:bg-indigo-50 hover:text-indigo-800 dark:border-blue-400 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-blue-300 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-200 whitespace-nowrap shrink-0"
          >
            <FileText className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span>{isHi ? 'नोट्स' : 'Notes'}</span>
          </Link>
        )}

        {publishedModules.has('solutions') && (
          <Link
            href={solutionsHref}
            className="inline-flex min-h-[32px] sm:min-h-[34px] items-center gap-1 rounded-lg border-[0.5px] border-solid border-blue-600 bg-slate-50 px-2.5 py-1 text-[11px] sm:text-xs font-medium text-slate-800 transition-colors hover:border-blue-700 hover:bg-indigo-50 hover:text-indigo-800 dark:border-blue-400 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-blue-300 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-200 whitespace-nowrap shrink-0"
          >
            <CheckCircle2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span>{isHi ? 'NCERT हल' : 'Solutions'}</span>
          </Link>
        )}

        {publishedModules.has('important-questions') && (
          <Link
            href={impQsHref}
            className="inline-flex min-h-[32px] sm:min-h-[34px] items-center gap-1 rounded-lg border-[0.5px] border-solid border-blue-600 bg-slate-50 px-2.5 py-1 text-[11px] sm:text-xs font-medium text-slate-800 transition-colors hover:border-blue-700 hover:bg-indigo-50 hover:text-indigo-800 dark:border-blue-400 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-blue-300 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-200 whitespace-nowrap shrink-0"
          >
            <HelpCircle className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span>{isHi ? 'महत्वपूर्ण' : 'Imp. Qs'}</span>
          </Link>
        )}

        {publishedModules.has('quiz') && (
          <Link
            href={quizHref}
            className="inline-flex min-h-[32px] sm:min-h-[34px] items-center gap-1 rounded-lg border-[0.5px] border-solid border-blue-600 bg-slate-50 px-2.5 py-1 text-[11px] sm:text-xs font-medium text-slate-800 transition-colors hover:border-blue-700 hover:bg-indigo-50 hover:text-indigo-800 dark:border-blue-400 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-blue-300 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-200 whitespace-nowrap shrink-0 sm:ml-auto"
          >
            <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span>{isHi ? 'क्विज़' : 'Quiz'}</span>
          </Link>
        )}
      </div>
    </article>
  );
}
