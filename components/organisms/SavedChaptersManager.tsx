'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  LogIn,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import {
  buildChapterUrl,
  buildExploreUrl,
  getMediumPrefix,
  isNonDefaultMedium,
} from '@/lib/i18n/languages';
import { groupBookmarksByParentSubject, parseGradeNumber } from '@/lib/study/analytics';
import type { ChapterSummaryDTO, ContentMedium, MediumId, ModuleSlug } from '@/lib/types/curriculum';

interface SavedChaptersManagerProps {
  medium: MediumId;
  catalogChapters: ChapterSummaryDTO[];
}

type SavedFilterMode = 'all' | 'urgent' | 'read';

const MODULE_LINKS: Array<{ slug: ModuleSlug; labelEn: string; labelHi: string }> = [
  { slug: 'overview', labelEn: 'Overview', labelHi: 'सारांश' },
  { slug: 'notes', labelEn: 'Notes', labelHi: 'नोट्स' },
  { slug: 'solutions', labelEn: 'Solutions', labelHi: 'हल' },
  { slug: 'important-questions', labelEn: 'Imp. Qs', labelHi: 'महत्वपूर्ण' },
  { slug: 'quiz', labelEn: 'Quiz', labelHi: 'क्विज़' },
];

function deriveBaseChapterHref(
  chapter: ChapterSummaryDTO | null,
  fallbackHref: string,
): string | null {
  if (chapter) {
    return `${getMediumPrefix(chapter.medium)}/${chapter.classSlug}/${chapter.subjectSlug}/${chapter.chapterSlug}`;
  }
  const clean = fallbackHref.startsWith('/en/') ? fallbackHref.slice(3) : fallbackHref;
  const parts = clean.split('/').filter(Boolean);
  if (parts.length >= 4 && isNonDefaultMedium(parts[0])) {
    return `/${parts.slice(0, 4).join('/')}`;
  }
  if (parts.length >= 3 && !isNonDefaultMedium(parts[0])) {
    return `/${parts.slice(0, 3).join('/')}`;
  }
  return null;
}

function deriveChapterMetaFromHref(href: string, fallbackMedium: MediumId) {
  const clean = href.startsWith('/en/') ? href.slice(3) : href;
  const parts = clean.split('/').filter(Boolean);
  const hasPrefix = parts.length > 0 && isNonDefaultMedium(parts[0]);
  const med: ContentMedium = hasPrefix ? (parts[0] as MediumId) : fallbackMedium;
  const offset = hasPrefix ? 1 : 0;
  return {
    medium: med,
    classSlug: parts[offset] || 'class',
    subjectSlug: parts[offset + 1] || 'subject',
    chapterSlug: parts[offset + 2] || 'chapter',
  };
}

export function SavedChaptersManager({
  medium,
  catalogChapters,
}: SavedChaptersManagerProps) {
  const isHi = medium === 'hi';
  const {
    user,
    authReady,
    userDataLoaded,
    signingIn,
    authError,
    signInWithGoogle,
    bookmarks,
    bookmarkPriorities,
    progressList,
    latestReading,
    isBookmarked,
    toggleBookmark,
    setBookmarkPriority,
    toggleChapterComplete,
    getChapterReadingStatus,
  } = useStudyApp();

  const [filterMode, setFilterMode] = useState<SavedFilterMode>('all');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // Organize ALL bookmarks systematically under Parent Subject + Class in syllabus order
  const allSubjectGroups = useMemo(
    () =>
      groupBookmarksByParentSubject(
        bookmarks,
        catalogChapters,
        bookmarkPriorities,
        {},
        progressList,
        'syllabus',
      ),
    [bookmarks, catalogChapters, bookmarkPriorities, progressList],
  );

  const visibleGroups = useMemo(() => {
    if (filterMode === 'all') return allSubjectGroups;
    return allSubjectGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => {
          const reading = getChapterReadingStatus(item.bookmark.chapterKey);
          if (filterMode === 'urgent') return item.priority === 'high';
          if (filterMode === 'read') return reading.status === 'completed';
          return true;
        }),
      }))
      .filter((group) => group.items.length > 0);
  }, [allSubjectGroups, filterMode, getChapterReadingStatus]);

  const counts = useMemo(() => {
    let urgent = 0;
    let read = 0;
    for (const g of allSubjectGroups) {
      urgent += g.urgentCount;
      read += g.completedCount;
    }
    return {
      total: bookmarks.length,
      urgent,
      read,
    };
  }, [allSubjectGroups, bookmarks.length]);

  const pickerResults = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    const list = q
      ? catalogChapters.filter(
          (ch) =>
            ch.title.toLowerCase().includes(q) ||
            ch.subjectName.toLowerCase().includes(q) ||
            ch.className.toLowerCase().includes(q),
        )
      : catalogChapters;
    return list.slice(0, 24);
  }, [catalogChapters, pickerQuery]);

  const toggleGroupCollapse = (groupKey: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  };

  if (!authReady || (user && !userDataLoaded)) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading saved chapters">
        <div className="h-10 w-56 rounded-lg bg-slate-100 dark:bg-slate-800/80 animate-pulse" />
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-slate-900/70 animate-pulse">
          <div className="h-4 w-48 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-12 w-full rounded-lg bg-slate-100 dark:bg-slate-800/60" />
          <div className="h-12 w-full rounded-lg bg-slate-100 dark:bg-slate-800/60" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <section
        aria-label={isHi ? 'सहेजे गए अध्यायों के लिए साइन इन आवश्यक है' : 'Sign in required for Saved Chapters'}
        className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900/75"
      >
        <div className="mx-auto max-w-md text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300">
            <Bookmark className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-3.5 font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            {isHi ? 'सहेजे गए अध्यायों के लिए साइन इन करें' : 'Sign In to Access Saved Chapters'}
          </h2>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {isHi
              ? 'अपने Google खाते से साइन इन करें ताकि आपके बुकमार्क, ज़रूरी प्राथमिकताएँ और पढ़े गए अध्याय हर डिवाइस पर सुरक्षित और सिंक रहें।'
              : 'Sign in with Google to bookmark chapters, flag urgent topics, and access your saved study list securely across phone, tablet, and desktop.'}
          </p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Cloud className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span>{isHi ? 'क्लाउड सिंक' : 'Cross-device sync'}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>{isHi ? 'आपके खाते में सुरक्षित' : 'Private to your account'}</span>
            </span>
          </div>

          {authError && (
            <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {authError}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={signingIn}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>
                {signingIn
                  ? isHi
                    ? 'कनेक्ट हो रहा है...'
                    : 'Signing in...'
                  : isHi
                    ? 'Google से साइन इन करें'
                    : 'Sign in with Google'}
              </span>
            </button>

            <Link
              href={buildExploreUrl(medium)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <span>{isHi ? 'एक्सप्लोर देखें' : 'Browse Chapters'}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-3">
      {/* Compact Top Control Bar: Minimal Filters + Add Chapters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {bookmarks.length > 0 ? (
          <div
            role="group"
            aria-label="Filter saved chapters"
            className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-100/90 p-0.5 dark:border-slate-800 dark:bg-slate-900"
          >
            {(
              [
                { id: 'all', label: isHi ? 'सभी' : 'All', count: counts.total },
                { id: 'urgent', label: isHi ? 'ज़रूरी' : 'Urgent', count: counts.urgent },
                { id: 'read', label: isHi ? 'पढ़ा हुआ' : 'Read', count: counts.read },
              ] as const
            ).map((tab) => {
              const active = filterMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`font-mono-num text-[11px] ${
                      active
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {isHi ? 'कोई अध्याय सहेजा नहीं गया' : 'No saved chapters yet'}
          </span>
        )}

        <button
          type="button"
          onClick={() => setPickerOpen((v) => !v)}
          aria-expanded={pickerOpen}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
        >
          {pickerOpen ? (
            <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <BookmarkPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>
            {pickerOpen
              ? isHi
                ? 'बंद करें'
                : 'Close'
              : isHi
                ? 'अध्याय जोड़ें'
                : 'Add Chapters'}
          </span>
        </button>
      </div>

      {/* Inline Quick Chapter Picker Drawer */}
      {pickerOpen && (
        <section className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="relative mb-2">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={pickerQuery}
              onChange={(e) => setPickerQuery(e.target.value)}
              placeholder={
                isHi ? 'अध्याय, विषय या कक्षा खोजें...' : 'Search chapter, subject, or class...'
              }
              className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-1 text-base text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:divide-slate-800/80">
            {pickerResults.length === 0 ? (
              <p className="p-3 text-center text-xs text-slate-500 dark:text-slate-400">
                No chapters matched &ldquo;{pickerQuery}&rdquo;.
              </p>
            ) : (
              pickerResults.map((ch) => {
                const saved = isBookmarked(ch.chapterKey);
                const gradeNum = parseGradeNumber(ch.classSlug || ch.className);
                const classCode = gradeNum < 99 ? String(gradeNum).padStart(2, '0') : 'NC';
                const href = buildChapterUrl(
                  ch.classSlug,
                  ch.subjectSlug,
                  ch.chapterSlug,
                  'overview',
                  ch.medium,
                );
                return (
                  <div
                    key={ch.chapterKey}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-900/70"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        title={ch.className}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono-num text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {classCode}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {ch.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {ch.subjectName} · <span className="font-mono-num">Ch {ch.number}</span>
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        toggleBookmark({
                          chapterKey: ch.chapterKey,
                          title: ch.title,
                          href,
                          subjectName: ch.subjectName,
                          className: ch.className,
                        })
                      }
                      aria-pressed={saved}
                      className={`inline-flex min-h-[32px] items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        saved
                          ? 'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      {saved ? (
                        <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{saved ? 'Saved' : 'Save'}</span>
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* Slim 1-Line Continue Reading Bar (only when student has recent reading activity) */}
      {latestReading && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200/80 bg-emerald-50/50 px-3 py-2 dark:border-emerald-900/60 dark:bg-emerald-950/25">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                  {latestReading.completed
                    ? isHi
                      ? 'अंतिम पढ़ा'
                      : 'Last Read'
                    : isHi
                      ? 'अभी पढ़ रहे'
                      : 'Reading Now'}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                  ·
                </span>
                <Link
                  href={buildChapterUrl(
                    latestReading.classSlug,
                    latestReading.subjectSlug,
                    latestReading.chapterSlug,
                    latestReading.lastModule,
                    latestReading.medium,
                  )}
                  className="font-medium text-slate-900 hover:text-indigo-700 dark:text-slate-100 dark:hover:text-indigo-300 truncate"
                >
                  {latestReading.chapterTitle}
                </Link>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isBookmarked(latestReading.chapterKey) && (
              <button
                type="button"
                onClick={() =>
                  toggleBookmark({
                    chapterKey: latestReading.chapterKey,
                    title: latestReading.chapterTitle,
                    href: buildChapterUrl(
                      latestReading.classSlug,
                      latestReading.subjectSlug,
                      latestReading.chapterSlug,
                      latestReading.lastModule,
                      latestReading.medium,
                    ),
                    subjectName: latestReading.subjectName,
                    className: latestReading.className,
                  })
                }
                aria-label={`Save ${latestReading.chapterTitle}`}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
              >
                <Bookmark className="h-3 w-3" aria-hidden="true" />
                <span>Save</span>
              </button>
            )}
            <Link
              href={buildChapterUrl(
                latestReading.classSlug,
                latestReading.subjectSlug,
                latestReading.chapterSlug,
                latestReading.lastModule,
                latestReading.medium,
              )}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 whitespace-nowrap"
            >
              <span>{isHi ? 'जारी रखें' : 'Resume'}</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}

      {/* Parent Subject + Numeric Class Grouped Bookmarks */}
      {bookmarks.length === 0 ? (
        <section className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-6 sm:p-8 text-center dark:border-slate-700 dark:bg-slate-900/40">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
            <Bookmark className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-2.5 font-display text-base font-semibold text-slate-900 dark:text-white">
            {isHi ? 'आपकी सहेजी सूची खाली है' : 'Your Saved List is Empty'}
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 max-w-sm mx-auto">
            {isHi
              ? 'अध्याय बुकमार्क करें — वे विषय और कक्षा के अनुसार व्यवस्थित हो जाएँगे।'
              : 'Bookmark chapters from Explore or while reading. They stay organized by subject and class.'}
          </p>
          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950"
            >
              <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
              <span>{isHi ? 'अध्याय चुनें' : 'Add Chapters'}</span>
            </button>
            <Link
              href={buildExploreUrl(medium)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <span>{isHi ? 'एक्सप्लोर देखें' : 'Browse Explore'}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      ) : visibleGroups.length === 0 ? (
        <section className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-5 text-center dark:border-slate-700 dark:bg-slate-900/40">
          <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">
            {filterMode === 'urgent'
              ? isHi
                ? 'कोई अध्याय ज़रूरी के रूप में चिह्नित नहीं है।'
                : 'No chapters marked as Urgent.'
              : isHi
                ? 'कोई अध्याय पढ़ा हुआ चिह्नित नहीं है।'
                : 'No chapters marked as Read yet.'}
          </p>
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className="mt-1.5 text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300"
          >
            {isHi ? `सभी ${bookmarks.length} अध्याय देखें` : `Show all ${bookmarks.length} saved`}
          </button>
        </section>
      ) : (
        <div className="space-y-3">
          {visibleGroups.map((group) => {
            const isCollapsed = Boolean(collapsedGroups[group.groupKey]);
            const readRatio =
              group.items.length > 0
                ? Math.round((group.completedCount / group.items.length) * 100)
                : 0;

            return (
              <section
                key={group.groupKey}
                aria-labelledby={`subject-group-${group.groupKey}`}
                className="rounded-xl border border-slate-200 bg-white overflow-hidden dark:border-slate-800 dark:bg-slate-900/70"
              >
                {/* Compact Parent Subject Header with Numeric Class Badge (06, 07, 10...) */}
                <h2 id={`subject-group-${group.groupKey}`} className="m-0">
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapse(group.groupKey)}
                    aria-expanded={!isCollapsed}
                    className="flex w-full items-center justify-between gap-2.5 bg-slate-50/90 px-3 py-2 text-left transition-colors hover:bg-slate-100/80 dark:bg-slate-950/70 dark:hover:bg-slate-800/70"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        title={group.className}
                        aria-label={group.className}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-indigo-600/12 font-mono-num text-xs font-bold tracking-tight text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300"
                      >
                        {group.classCode}
                      </span>
                      <span className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                          {group.subjectName}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-normal text-slate-500 dark:text-slate-400 font-mono-num">
                          <span>
                            {group.items.length} {group.items.length === 1 ? 'ch' : 'chs'}
                          </span>
                          {group.urgentCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-700 dark:text-amber-400 font-medium">
                                {group.urgentCount} urgent
                              </span>
                            </>
                          )}
                          {group.completedCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                {group.completedCount}/{group.items.length} read
                              </span>
                            </>
                          )}
                        </span>
                      </span>
                    </span>

                    {isCollapsed ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    ) : (
                      <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                    )}
                  </button>
                </h2>

                {/* Ultra-thin Group Read Progress Hairline */}
                <div className="h-[2px] w-full bg-slate-100 dark:bg-slate-800/80" aria-hidden="true">
                  <div
                    className="h-full bg-emerald-500 transition-[width] duration-300"
                    style={{ width: `${readRatio}%` }}
                  />
                </div>

                {/* Compact Bookmarked Chapters List */}
                {!isCollapsed && (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {group.items.map((item) => {
                      const reading = getChapterReadingStatus(item.bookmark.chapterKey);
                      const isUrgent = item.priority === 'high';
                      const isRead = reading.status === 'completed';
                      const showGreenTick = reading.status !== 'none';

                      const tickLabel = isRead
                        ? isHi
                          ? 'पढ़ा हुआ'
                          : 'Read'
                        : reading.isCurrent
                          ? isHi
                            ? 'अभी पढ़ रहे'
                            : 'Reading'
                          : isHi
                            ? 'हाल में'
                            : 'Recent';

                      const baseChapterHref = deriveBaseChapterHref(
                        item.chapter,
                        item.bookmark.href,
                      );
                      const primaryHref = baseChapterHref
                        ? `${baseChapterHref}/${reading.lastModule ?? 'overview'}`
                        : item.bookmark.href;

                      const handleToggleMarkRead = () => {
                        const fallbackMeta = deriveChapterMetaFromHref(item.bookmark.href, medium);
                        toggleChapterComplete({
                          chapterKey: item.chapter?.chapterKey ?? item.bookmark.chapterKey,
                          medium: item.chapter?.medium ?? fallbackMeta.medium,
                          classSlug: item.chapter?.classSlug ?? fallbackMeta.classSlug,
                          subjectSlug: item.chapter?.subjectSlug ?? fallbackMeta.subjectSlug,
                          chapterSlug: item.chapter?.chapterSlug ?? fallbackMeta.chapterSlug,
                          chapterTitle: item.chapter?.title ?? item.bookmark.title,
                          subjectName: item.chapter?.subjectName ?? item.subjectName,
                          className: item.chapter?.className ?? item.className,
                          lastModule: reading.lastModule ?? 'overview',
                          percentComplete: isRead ? 40 : 100,
                          completed: isRead,
                        });
                      };

                      return (
                        <li
                          key={item.bookmark.id}
                          className={`px-3 py-2.5 transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-900/50 ${
                            isRead ? 'bg-slate-50/40 dark:bg-slate-950/30' : ''
                          }`}
                        >
                          {/* Row 1: Chapter Index, Title + Reading Status Tick, Urgent & Mark Read Checkboxes, Remove */}
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
                              <span className="mt-0.5 sm:mt-0 flex h-6 w-6 shrink-0 items-center justify-center rounded bg-slate-100 font-mono-num text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {item.chapterNumber < 999
                                  ? String(item.chapterNumber).padStart(2, '0')
                                  : '•'}
                              </span>

                              <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <Link
                                  href={primaryHref}
                                  className={`font-display text-xs sm:text-sm font-semibold transition-colors hover:text-indigo-700 dark:hover:text-indigo-300 ${
                                    isRead
                                      ? 'text-slate-500 line-through decoration-slate-300 dark:text-slate-400 dark:decoration-slate-600'
                                      : 'text-slate-900 dark:text-slate-100'
                                  }`}
                                >
                                  {item.bookmark.title}
                                </Link>

                                {showGreenTick && (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                    <CheckCircle2
                                      className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span>{tickLabel}</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Compact 2-Checkbox Controls (Urgent, Mark Read) + Remove */}
                            <div className="flex items-center justify-between sm:justify-end gap-2 pl-8 sm:pl-0 shrink-0">
                              <div className="flex items-center gap-3">
                                <label className="inline-flex min-h-[30px] cursor-pointer select-none items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                  <input
                                    type="checkbox"
                                    checked={isUrgent}
                                    onChange={(e) =>
                                      setBookmarkPriority(
                                        item.bookmark.chapterKey,
                                        e.target.checked ? 'high' : 'normal',
                                      )
                                    }
                                    className="h-4 w-4 rounded border-slate-300 accent-amber-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 dark:border-slate-600"
                                  />
                                  <span
                                    className={
                                      isUrgent
                                        ? 'font-semibold text-amber-700 dark:text-amber-400'
                                        : ''
                                    }
                                  >
                                    {isHi ? 'ज़रूरी' : 'Urgent'}
                                  </span>
                                </label>

                                <label className="inline-flex min-h-[30px] cursor-pointer select-none items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                  <input
                                    type="checkbox"
                                    checked={isRead}
                                    onChange={handleToggleMarkRead}
                                    className="h-4 w-4 rounded border-slate-300 accent-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 dark:border-slate-600"
                                  />
                                  <span
                                    className={
                                      isRead
                                        ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                        : ''
                                    }
                                  >
                                    {isHi ? 'पढ़ा हुआ' : 'Mark Read'}
                                  </span>
                                </label>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  toggleBookmark({
                                    chapterKey: item.bookmark.chapterKey,
                                    title: item.bookmark.title,
                                    href: item.bookmark.href,
                                    subjectName: item.subjectName,
                                    className: item.className,
                                  })
                                }
                                title="Remove from Saved"
                                aria-label={`Remove ${item.bookmark.title} from Saved`}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 transition-colors shrink-0"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          {/* Row 2: Dedicated Separate Row Showing ALL 5 Modules */}
                          {baseChapterHref && (
                            <nav
                              aria-label={`${item.bookmark.title} study modules`}
                              className="mt-2 pt-1.5 sm:pl-8 border-t border-slate-100 dark:border-slate-800/80 flex items-center gap-1 overflow-x-auto no-scrollbar"
                            >
                              {MODULE_LINKS.map((mod) => {
                                const isLastReadMod =
                                  reading.status !== 'none' && reading.lastModule === mod.slug;
                                return (
                                  <Link
                                    key={mod.slug}
                                    href={`${baseChapterHref}/${mod.slug}`}
                                    className={`inline-flex min-h-[28px] items-center rounded-md border-[0.5px] border-solid border-blue-600 hover:border-blue-700 dark:border-blue-400 dark:hover:border-blue-300 px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                                      isLastReadMod
                                        ? 'bg-indigo-50 text-indigo-700 font-semibold dark:bg-indigo-950/60 dark:text-indigo-300'
                                        : 'bg-slate-50/70 text-slate-600 hover:bg-indigo-50/60 hover:text-indigo-700 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:text-indigo-300'
                                    }`}
                                  >
                                    {isHi ? mod.labelHi : mod.labelEn}
                                  </Link>
                                );
                              })}
                            </nav>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
