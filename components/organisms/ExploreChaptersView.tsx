'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  FileText,
  HelpCircle,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import { buildChapterUrl, resolvePublishedModules } from '@/lib/i18n/languages';
import type { ChapterSummaryDTO, MediumId } from '@/lib/types/curriculum';

interface ExploreChaptersViewProps {
  medium: MediumId;
  chapters: ChapterSummaryDTO[];
}

type QuickStatusFilter = 'all' | 'reading' | 'bookmarked';

function matchesTitleOnly(title: string, rawQuery: string): boolean {
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) return true;
  const lowerTitle = title.toLowerCase();
  if (lowerTitle.includes(trimmed)) return true;
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  return tokens.every((tok) => lowerTitle.includes(tok));
}

export function ExploreChaptersView({ medium, chapters }: ExploreChaptersViewProps) {
  const isHi = medium === 'hi';
  const { isBookmarked, toggleBookmark, getChapterReadingStatus } = useStudyApp();

  const [titleQuery, setTitleQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<QuickStatusFilter>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const classOptions = useMemo(() => {
    const map = new Map<string, { slug: string; name: string }>();
    for (const ch of chapters) {
      if (!map.has(ch.classSlug)) {
        map.set(ch.classSlug, { slug: ch.classSlug, name: ch.className });
      }
    }
    return Array.from(map.values());
  }, [chapters]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    for (const ch of chapters) {
      if (selectedClass === 'all' || ch.classSlug === selectedClass) {
        set.add(ch.subjectName);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [chapters, selectedClass]);

  const activeSubject =
    selectedSubject !== 'all' && !subjectOptions.includes(selectedSubject)
      ? 'all'
      : selectedSubject;

  const filteredChapters = useMemo(() => {
    return chapters.filter((ch) => {
      // Strictly search ONLY inside chapter.title as requested
      if (!matchesTitleOnly(ch.title, titleQuery)) return false;
      if (selectedClass !== 'all' && ch.classSlug !== selectedClass) return false;
      if (activeSubject !== 'all' && ch.subjectName !== activeSubject) return false;
      if (statusFilter === 'bookmarked' && !isBookmarked(ch.chapterKey)) return false;
      if (statusFilter === 'reading' && getChapterReadingStatus(ch.chapterKey).status === 'none') {
        return false;
      }
      return true;
    });
  }, [
    chapters,
    titleQuery,
    selectedClass,
    activeSubject,
    statusFilter,
    isBookmarked,
    getChapterReadingStatus,
  ]);

  const hasActiveFilters =
    titleQuery.trim().length > 0 ||
    selectedClass !== 'all' ||
    activeSubject !== 'all' ||
    statusFilter !== 'all';

  const resetAllFilters = () => {
    setTitleQuery('');
    setSelectedClass('all');
    setSelectedSubject('all');
    setStatusFilter('all');
  };

  return (
    <div className="space-y-4">
      {/* Top Search Bar — Strictly searches in chapter titles only */}
      <section
        aria-label="Search chapter titles"
        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900/60"
      >
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <label htmlFor="explore-title-search" className="sr-only">
              {isHi ? 'केवल अध्याय शीर्षक में खोजें' : 'Search chapter titles only'}
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500"
              aria-hidden="true"
            />
            <input
              id="explore-title-search"
              type="search"
              value={titleQuery}
              onChange={(e) => setTitleQuery(e.target.value)}
              placeholder={
                isHi
                  ? 'अध्याय शीर्षक से खोजें (जैसे प्रकाश, बल, भिन्न)...'
                  : 'Search chapter titles only...'
              }
              autoComplete="off"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white pl-9 pr-9 py-2 text-base text-slate-900 placeholder:text-slate-400 transition-colors focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-400"
            />
            {titleQuery && (
              <button
                type="button"
                onClick={() => setTitleQuery('')}
                aria-label="Clear chapter title search"
                className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            aria-controls="explore-filter-drawer"
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              filtersOpen || selectedClass !== 'all' || activeSubject !== 'all' || statusFilter !== 'all'
                ? 'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{isHi ? 'फ़िल्टर' : 'Filters'}</span>
          </button>
        </div>

        {/* Status Bar & Scope Hint */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="font-mono-num">
            {isHi
              ? `${filteredChapters.length} / ${chapters.length} अध्याय`
              : `Showing ${filteredChapters.length} of ${chapters.length} chapters`}
            {titleQuery.trim() ? (isHi ? ' · शीर्षक मिलान' : ' · Title match') : ''}
          </span>

          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Quick status filter"
              className="inline-flex items-center gap-0.5 rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800"
            >
              {(
                [
                  { id: 'all', label: isHi ? 'सभी' : 'All' },
                  { id: 'reading', label: isHi ? 'पढ़े हुए' : 'Reading' },
                  { id: 'bookmarked', label: isHi ? 'सहेजे' : 'Saved' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    statusFilter === opt.id
                      ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-950 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="text-[11px] font-semibold text-indigo-700 hover:underline dark:text-indigo-300 whitespace-nowrap"
              >
                {isHi ? 'रीसेट' : 'Reset'}
              </button>
            )}
          </div>
        </div>

        {/* Expandable Class & Subject Quick Filters */}
        {filtersOpen && (
          <div
            id="explore-filter-drawer"
            className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5"
          >
            {classOptions.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0 mr-1">
                  {isHi ? 'कक्षा:' : 'Class:'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedClass('all')}
                  className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedClass === 'all'
                      ? 'bg-slate-900 text-white dark:bg-indigo-500 dark:text-slate-950'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {isHi ? 'सभी कक्षाएँ' : 'All Classes'}
                </button>
                {classOptions.map((cls) => (
                  <button
                    key={cls.slug}
                    type="button"
                    onClick={() => setSelectedClass(cls.slug)}
                    className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selectedClass === cls.slug
                        ? 'bg-slate-900 text-white dark:bg-indigo-500 dark:text-slate-950'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {cls.name}
                  </button>
                ))}
              </div>
            )}

            {subjectOptions.length > 1 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0 mr-1">
                  {isHi ? 'विषय:' : 'Subject:'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedSubject('all')}
                  className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    activeSubject === 'all'
                      ? 'bg-indigo-600 text-white dark:bg-indigo-500 dark:text-slate-950'
                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {isHi ? 'सभी विषय' : 'All Subjects'}
                </button>
                {subjectOptions.map((subj) => (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => setSelectedSubject(subj)}
                    className={`min-h-[32px] rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      activeSubject === subj
                        ? 'bg-indigo-600 text-white dark:bg-indigo-500 dark:text-slate-950'
                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 dark:bg-slate-950 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {subj}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* All Chapters List View with compact Class & Generic Subject labels on top-right border */}
      {filteredChapters.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-8 text-center dark:border-slate-700 dark:bg-slate-900/40">
          <p className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
            {titleQuery.trim()
              ? isHi
                ? `"${titleQuery}" से मेल खाने वाला कोई अध्याय शीर्षक नहीं मिला`
                : `No chapter titles matched "${titleQuery}"`
              : isHi
                ? 'इस फ़िल्टर के लिए कोई अध्याय उपलब्ध नहीं है'
                : 'No chapters match the current filter'}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {isHi
              ? 'कृपया कोई अन्य अध्याय शीर्षक खोजें या फ़िल्टर रीसेट करें।'
              : 'Search checks chapter titles only. Try a shorter keyword or reset your filters.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-3 inline-flex min-h-[38px] items-center rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950"
            >
              {isHi ? 'सभी अध्याय दिखाएँ' : 'Show All Chapters'}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3.5 pt-1" role="list" aria-label="All published NCERT chapters">
          {filteredChapters.map((chapter) => {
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
            const saved = isBookmarked(chapter.chapterKey);
            const reading = getChapterReadingStatus(chapter.chapterKey);
            const showGreenTick = reading.status !== 'none';
            const tickText =
              reading.status === 'completed'
                ? isHi
                  ? 'पूर्ण'
                  : 'Done'
                : reading.isCurrent
                  ? isHi
                    ? 'पढ़ रहे हैं'
                    : 'Reading'
                  : isHi
                    ? 'हाल में'
                    : 'Recent';

            return (
              <article
                key={chapter.chapterKey}
                role="listitem"
                className="relative rounded-xl border border-slate-200 bg-white px-3 pt-3 pb-2.5 sm:px-4 sm:pt-3.5 sm:pb-3 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-slate-700"
              >
                {/* Very compact Class & Generic Subject name label anchored cleanly on top-right border */}
                <span
                  aria-label={`${chapter.className}, ${chapter.subjectName}`}
                  className="pointer-events-none absolute -top-[8px] right-3 inline-flex items-center gap-1 bg-white px-1.5 text-[10px] leading-none font-medium tracking-tight text-slate-500 dark:bg-[#0B1120] dark:text-slate-400 whitespace-nowrap"
                >
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {chapter.className}
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                    ·
                  </span>
                  <span>{chapter.subjectName}</span>
                </span>

                <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg border border-indigo-700/70 bg-gradient-to-br from-indigo-600 to-indigo-700 font-mono-num text-xs sm:text-sm font-bold text-white shadow-2xs dark:border-indigo-400/30 dark:from-indigo-500 dark:to-indigo-700">
                    {String(chapter.number).padStart(2, '0')}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-sm sm:text-[15px] font-semibold leading-snug text-slate-900 dark:text-slate-100">
                      <Link
                        href={overviewHref}
                        className="hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
                      >
                        {chapter.title}
                      </Link>
                    </h2>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                      <span>{isHi ? `अध्याय ${chapter.number}` : `Ch ${chapter.number}`}</span>
                      <span aria-hidden="true">·</span>
                      <span>{chapter.estimatedMinutes} min</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-indigo-700 dark:text-indigo-300 font-medium">
                        {chapter.quizCount} MCQs
                      </span>
                      {showGreenTick && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 font-sans font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2
                              className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{tickText}</span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Quick Bookmark Button */}
                  <button
                    type="button"
                    onClick={() =>
                      toggleBookmark({
                        chapterKey: chapter.chapterKey,
                        title: chapter.title,
                        href: overviewHref,
                        subjectName: chapter.subjectName,
                        className: chapter.className,
                      })
                    }
                    aria-pressed={saved}
                    aria-label={
                      saved
                        ? `Remove ${chapter.title} from Saved`
                        : `Bookmark ${chapter.title}`
                    }
                    className={`inline-flex min-h-[38px] min-w-[38px] items-center justify-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      saved
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {saved ? (
                      <BookmarkCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Bookmark className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline">
                      {saved ? (isHi ? 'सहेजा' : 'Saved') : isHi ? 'सहेजें' : 'Save'}
                    </span>
                  </button>
                </div>

                {/* Compact Direct Module Links (strictly published modules) */}
                <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
                  {publishedModules.has('overview') && (
                    <Link
                      href={overviewHref}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/60 whitespace-nowrap shrink-0"
                    >
                      <BookOpen className="h-3 w-3" aria-hidden="true" />
                      <span>{isHi ? 'सारांश' : 'Overview'}</span>
                    </Link>
                  )}
                  {publishedModules.has('notes') && (
                    <Link
                      href={notesHref}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/60 whitespace-nowrap shrink-0"
                    >
                      <FileText className="h-3 w-3" aria-hidden="true" />
                      <span>{isHi ? 'नोट्स' : 'Notes'}</span>
                    </Link>
                  )}
                  {publishedModules.has('solutions') && (
                    <Link
                      href={solutionsHref}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/60 whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      <span>{isHi ? 'NCERT हल' : 'Solutions'}</span>
                    </Link>
                  )}
                  {publishedModules.has('important-questions') && (
                    <Link
                      href={impQsHref}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/60 whitespace-nowrap shrink-0"
                    >
                      <HelpCircle className="h-3 w-3" aria-hidden="true" />
                      <span>{isHi ? 'महत्वपूर्ण' : 'Imp. Qs'}</span>
                    </Link>
                  )}
                  {publishedModules.has('quiz') && (
                    <Link
                      href={quizHref}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-800 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-indigo-600 dark:hover:bg-indigo-950/60 whitespace-nowrap shrink-0 sm:ml-auto"
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      <span>{isHi ? 'क्विज़' : 'Quiz'}</span>
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
