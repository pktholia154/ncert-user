'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Search, X } from 'lucide-react';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import { matchesLang } from '@/lib/i18n/languages';
import { searchCurriculum } from '@/lib/data/firestore-reader';
import type { MediumId, SearchHit } from '@/lib/types/curriculum';

interface HomeSearchToolbarProps {
  medium: MediumId;
  searchIndex: SearchHit[];
}

const ANIMATED_TOPICS_EN = [
  'Solutions',
  'Notes',
  'Books',
  'Question Bank',
  'Quiz',
  'Previous Papers (PYQ)',
  'Exemplars',
] as const;

const ANIMATED_TOPICS_HI = [
  'NCERT हल (Solutions)',
  'नोट्स (Notes)',
  'पुस्तकें (Books)',
  'प्रश्न बैंक (Question Bank)',
  'क्विज़ (Quiz)',
  'पिछले पेपर (PYQ)',
  'एक्ज़ेम्पलर (Exemplars)',
] as const;

const CYCLE_INTERVAL_MS = 2400;

export function HomeSearchToolbar({ medium, searchIndex }: HomeSearchToolbarProps) {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [topicIndex, setTopicIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const { catalog } = useStudyApp();
  const isHi = medium === 'hi';

  const topics = isHi ? ANIMATED_TOPICS_HI : ANIMATED_TOPICS_EN;
  const activeTopic = topics[topicIndex % topics.length];

  // Cycle animated placeholder keywords when input is empty
  useEffect(() => {
    if (query.length > 0) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setTopicIndex((prev) => (prev + 1) % topics.length);
      }
    }, CYCLE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [query.length, topics.length]);

  // Press "/" anywhere outside an input to focus the search bar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Instant zero-read client search powered by CDN-cached `/api/catalog` filtered via `matchesLang`,
  // seamlessly falling back to SSR `searchIndex` on first paint before catalog hydration.
  const activeSearchIndex = useMemo<SearchHit[]>(() => {
    if (catalog && catalog.items.length > 0) {
      return catalog.items
        .filter((item) => matchesLang(item.medium, medium))
        .map((item) => ({
          chapterKey: item.chapterKey,
          conceptKey: item.conceptKey,
          title: item.title,
          shortDescription: `${item.className} ${item.subjectName} Chapter ${item.number}`,
          medium: item.medium,
          classSlug: item.classSlug,
          className: item.className,
          subjectSlug: item.subjectSlug,
          subjectName: item.subjectName,
          bookTitle: item.bookTitle,
          chapterSlug: item.chapterSlug,
          number: item.number,
          href: item.url,
        }));
    }
    return searchIndex;
  }, [catalog, medium, searchIndex]);

  const results = useMemo(
    () => searchCurriculum(activeSearchIndex, query, 7),
    [activeSearchIndex, query],
  );
  const showResults = focused && query.trim().length > 0;
  const showAnimatedPlaceholder = query.length === 0;

  return (
    <div className="w-full flex flex-col gap-2 sm:gap-3 lg:flex-row lg:items-center lg:justify-between">
      {/* Unified Chapter & Topic Search Bar */}
      <div className="relative w-full flex-1">
        <label htmlFor="curriculum-search" className="sr-only">
          Search NCERT Solutions, Notes, Books, Question Bank, Quiz, Previous Papers (PYQ), and Exemplars
        </label>
        <div className="group relative flex items-center">
          <Search
            className={`pointer-events-none absolute left-3.5 z-10 h-4 w-4 sm:h-[18px] sm:w-[18px] transition-colors duration-150 ${
              focused
                ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-slate-500 group-hover:text-indigo-600 dark:text-slate-400 dark:group-hover:text-indigo-400'
            }`}
            aria-hidden="true"
          />

          <input
            ref={inputRef}
            id="curriculum-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 180)}
            placeholder=""
            className="w-full min-h-[44px] sm:min-h-[48px] rounded-[4px] border-2 border-slate-300/95 bg-white pl-10 sm:pl-11 pr-10 sm:pr-12 py-2 text-base text-slate-900 shadow-[0_2px_10px_rgba(15,23,42,0.06),0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-150 hover:border-indigo-400/90 hover:shadow-[0_4px_16px_rgba(79,70,229,0.10)] focus:border-indigo-600 focus:outline-none focus:ring-4 focus:ring-indigo-500/12 focus:shadow-[0_6px_22px_rgba(79,70,229,0.14)] dark:border-slate-600/90 dark:bg-slate-900/95 dark:text-slate-100 dark:shadow-[0_2px_14px_rgba(0,0,0,0.45)] dark:hover:border-indigo-400/80 dark:focus:border-indigo-400 dark:focus:ring-indigo-400/15 [&::-webkit-search-cancel-button]:appearance-none"
            autoComplete="off"
          />

          {/* Animated Minimal Placeholder Overlay */}
          {showAnimatedPlaceholder && (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0 left-10 sm:left-11 right-10 sm:right-12 flex items-center gap-1.5 overflow-hidden text-sm sm:text-[15px] select-none transition-opacity duration-150 ${
                focused ? 'opacity-65' : 'opacity-100'
              }`}
            >
              <span className="shrink-0 text-slate-500 dark:text-slate-400">
                {isHi ? 'खोजें' : 'Search'}
              </span>
              <span className="relative inline-flex h-6 flex-1 items-center overflow-hidden">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={activeTopic}
                    initial={prefersReducedMotion ? { opacity: 0 } : { y: 12, opacity: 0 }}
                    animate={prefersReducedMotion ? { opacity: 1 } : { y: 0, opacity: 1 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { y: -12, opacity: 0 }}
                    transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                    className="block truncate font-semibold text-indigo-700 dark:text-indigo-300"
                  >
                    {activeTopic}
                  </motion.span>
                </AnimatePresence>
              </span>
            </div>
          )}

          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search query"
              className="absolute right-2.5 z-10 flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="pointer-events-none absolute right-3 hidden sm:inline-flex h-6 min-w-[24px] items-center justify-center rounded-md border border-slate-200/90 bg-slate-50 px-1.5 font-mono-num text-[11px] font-semibold text-slate-400 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400"
            >
              /
            </kbd>
          )}
        </div>

        {/* Instant Ranked Search Results Panel */}
        {showResults && (
          <div
            role="region"
            aria-label="Search results"
            data-nosnippet="true"
            className="absolute left-0 right-0 top-full z-30 mt-2 overflow-hidden rounded-2xl border border-slate-200/95 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
          >
            {results.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {results.map((hit) => (
                  <li key={hit.chapterKey}>
                    <Link
                      href={hit.href}
                      className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {hit.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {hit.className} · {hit.subjectName} · Ch {hit.number}
                        </p>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-4 py-4 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                No chapters matched{' '}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  &ldquo;{query}&rdquo;
                </span>
                . Try searching by chapter title, subject, or class name.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
