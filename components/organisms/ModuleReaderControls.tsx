'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ListTree,
} from 'lucide-react';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import { buildChapterUrl, resolvePublishedModules } from '@/lib/i18n/languages';
import type { ContentMedium, ModuleSlug } from '@/lib/types/curriculum';

interface ModuleReaderControlsProps {
  medium: ContentMedium;
  classSlug: string;
  className: string;
  subjectSlug: string;
  subjectName: string;
  chapterSlug: string;
  chapterKey: string;
  chapterTitle: string;
  activeModule: ModuleSlug;
  availableModules?: string[];
  tocItems: Array<{ id: string; label: string }>;
}

const MODULE_TABS: Array<{ slug: ModuleSlug; labelEn: string; labelHi: string }> = [
  { slug: 'overview', labelEn: 'Overview', labelHi: 'सारांश' },
  { slug: 'notes', labelEn: 'Notes', labelHi: 'नोट्स' },
  { slug: 'solutions', labelEn: 'Solutions', labelHi: 'NCERT हल' },
  { slug: 'important-questions', labelEn: 'Important Qs', labelHi: 'महत्वपूर्ण प्रश्न' },
  { slug: 'quiz', labelEn: 'MCQ Quizzes', labelHi: 'MCQ क्विज़' },
];

export function ModuleStickyTabs({
  medium,
  classSlug,
  className,
  subjectSlug,
  subjectName,
  chapterSlug,
  chapterKey,
  chapterTitle,
  activeModule,
  availableModules,
}: Omit<ModuleReaderControlsProps, 'tocItems'>) {
  const isHi = medium === 'hi';
  const publishedSet = new Set(resolvePublishedModules(availableModules));
  const visibleTabs = MODULE_TABS.filter(
    (tab) => tab.slug === activeModule || publishedSet.has(tab.slug),
  );
  const moduleHref = (mod: ModuleSlug) =>
    buildChapterUrl(classSlug, subjectSlug, chapterSlug, mod, medium);
  const {
    user,
    recordChapterVisit,
    toggleChapterComplete,
    toggleBookmark,
    isBookmarked,
    progressList,
  } = useStudyApp();

  const bookmarked = isBookmarked(chapterKey);
  const currentProgress = progressList.find((p) => p.chapterKey === chapterKey);
  const completed = currentProgress?.completed ?? false;
  const lastRecordedKeyRef = useRef<string | null>(null);
  const uid = user?.uid ?? '';

  // Record visit so Continue Reading card updates automatically (deduped per auth state + route)
  useEffect(() => {
    const visitKey = `${uid}:${chapterKey}:${activeModule}`;
    if (lastRecordedKeyRef.current === visitKey) return;
    lastRecordedKeyRef.current = visitKey;

    const moduleProgressMap: Record<ModuleSlug, number> = {
      overview: 25,
      notes: 55,
      solutions: 75,
      'important-questions': 90,
      quiz: 100,
    };
    const nextPercent = Math.max(
      currentProgress?.percentComplete ?? 0,
      moduleProgressMap[activeModule],
    );
    void recordChapterVisit({
      chapterKey,
      medium,
      classSlug,
      subjectSlug,
      chapterSlug,
      chapterTitle,
      subjectName,
      className,
      lastModule: activeModule,
      percentComplete: nextPercent,
      completed: currentProgress?.completed ?? false,
    });
    // Only record on route/module navigation or initial auth hydration
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, chapterKey, activeModule]);

  return (
    <div
      data-nosnippet="true"
      className="sticky sticky-below-header z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B1120]/95"
    >
      <div className="mx-auto max-w-6xl px-3 sm:px-5 flex items-center justify-between gap-2">
        <nav
          aria-label="Chapter study modules"
          className="flex items-center gap-1 overflow-x-auto py-1.5 no-scrollbar"
        >
          {visibleTabs.map((tab) => {
            const active = tab.slug === activeModule;
            return (
              <Link
                key={tab.slug}
                href={moduleHref(tab.slug)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[32px] sm:min-h-[34px] inline-flex items-center rounded-lg px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-indigo-600 text-white dark:bg-indigo-500 dark:text-slate-950'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                {isHi ? tab.labelHi : tab.labelEn}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              toggleBookmark({
                chapterKey,
                title: chapterTitle,
                href: moduleHref(activeModule),
                subjectName,
                className,
              })
            }
            aria-pressed={bookmarked}
            aria-label={bookmarked ? 'Remove chapter bookmark' : 'Bookmark chapter'}
            className={`inline-flex min-h-[32px] min-w-[32px] items-center justify-center gap-1 rounded-lg border px-2 sm:px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              bookmarked
                ? 'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {bookmarked ? (
              <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{bookmarked ? 'Saved' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              toggleChapterComplete({
                chapterKey,
                medium,
                classSlug,
                subjectSlug,
                chapterSlug,
                chapterTitle,
                subjectName,
                className,
                lastModule: activeModule,
                percentComplete: completed ? 40 : 100,
                completed,
              })
            }
            aria-pressed={completed}
            aria-label={completed ? 'Mark chapter incomplete' : 'Mark chapter completed'}
            className={`inline-flex min-h-[32px] min-w-[32px] items-center justify-center gap-1 rounded-lg border px-2 sm:px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              completed
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{completed ? 'Completed' : 'Mark Done'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function CollapsibleToc({
  items,
}: {
  items: Array<{ id: string; label: string }>;
}) {
  const [open, setOpen] = useState(true);
  if (items.length === 0) return null;

  return (
    <aside
      aria-label="Table of Contents"
      data-nosnippet="true"
      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-left text-xs font-semibold text-slate-900 dark:text-slate-100"
      >
        <span className="inline-flex items-center gap-1.5">
          <ListTree className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <span>On This Page ({items.length})</span>
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4 text-slate-400" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
        )}
      </button>

      {open && (
        <ol className="mt-2 space-y-1 border-t border-slate-200/80 pt-2 dark:border-slate-800">
          {items.map((item) => (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                className="block rounded-md px-2 py-1 text-xs leading-snug text-slate-600 hover:bg-white hover:text-indigo-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-indigo-300 transition-colors"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
