import React from 'react';
import Link from 'next/link';
import { BookOpen, CheckCircle2, FileText, HelpCircle, Sparkles } from 'lucide-react';
import type { ChapterSummaryDTO } from '@/lib/types/curriculum';

interface ChapterRowProps {
  chapter: ChapterSummaryDTO;
}

export function ChapterRow({ chapter }: ChapterRowProps) {
  const baseHref = `/${chapter.medium}/${chapter.classSlug}/${chapter.subjectSlug}/${chapter.chapterSlug}`;
  const isHi = chapter.medium === 'hi';

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-slate-700">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-4 min-w-0">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 font-mono-num text-sm font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
            {String(chapter.number).padStart(2, '0')}
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              <Link
                href={`${baseHref}/overview`}
                className="hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
              >
                {chapter.title}
              </Link>
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300 max-w-3xl">
              {chapter.shortDescription}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono-num">
              <span>
                {isHi ? `अध्याय ${chapter.number}` : `Chapter ${chapter.number}`}
              </span>
              <span aria-hidden="true">·</span>
              <span>{chapter.estimatedMinutes} min study</span>
              <span aria-hidden="true">·</span>
              <span>{chapter.quizCount} practice MCQs</span>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Quick-Access Module & Quiz Tier Links */}
      <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
        <Link
          href={`${baseHref}/overview`}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-200 whitespace-nowrap shrink-0"
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isHi ? 'सारांश' : 'Overview'}</span>
        </Link>

        <Link
          href={`${baseHref}/notes`}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-200 whitespace-nowrap shrink-0"
        >
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isHi ? 'नोट्स' : 'Notes'}</span>
        </Link>

        <Link
          href={`${baseHref}/solutions`}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-200 whitespace-nowrap shrink-0"
        >
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isHi ? 'NCERT हल' : 'Solutions'}</span>
        </Link>

        <Link
          href={`${baseHref}/important-questions`}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-200 whitespace-nowrap shrink-0"
        >
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isHi ? 'महत्वपूर्ण प्रश्न' : 'Important Qs'}</span>
        </Link>

        <div className="inline-flex flex-wrap items-center gap-1.5 sm:ml-auto">
          <Link
            href={`${baseHref}/quiz`}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400 dark:text-slate-950 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isHi ? 'MCQ क्विज़' : 'MCQ Quizzes'}</span>
          </Link>

          <div
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800/70"
            aria-label={`Direct quiz tiers for ${chapter.title}`}
          >
            <Link
              href={`${baseHref}/quiz?tier=foundation`}
              className="rounded-md px-2 py-1 font-medium text-slate-700 hover:bg-white hover:text-indigo-700 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-indigo-300 transition-colors whitespace-nowrap"
            >
              Foundation
            </Link>
            <Link
              href={`${baseHref}/quiz?tier=board`}
              className="rounded-md px-2 py-1 font-medium text-slate-700 hover:bg-white hover:text-indigo-700 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-indigo-300 transition-colors whitespace-nowrap"
            >
              Board
            </Link>
            <Link
              href={`${baseHref}/quiz?tier=competitive`}
              className="rounded-md px-2 py-1 font-medium text-slate-700 hover:bg-white hover:text-indigo-700 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-indigo-300 transition-colors whitespace-nowrap"
            >
              Competitive
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
