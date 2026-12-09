'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Languages, Search, X } from 'lucide-react';
import { searchCurriculum } from '@/lib/data/firestore-reader';
import type { MediumId, SearchHit } from '@/lib/types/curriculum';

interface HomeSearchToolbarProps {
  medium: MediumId;
  searchIndex: SearchHit[];
  hasHindiContent?: boolean;
}

export function HomeSearchToolbar({
  medium,
  searchIndex,
  hasHindiContent = false,
}: HomeSearchToolbarProps) {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const isHi = medium === 'hi';

  const results = useMemo(() => searchCurriculum(searchIndex, query, 7), [searchIndex, query]);
  const showResults = focused && query.trim().length > 0;

  return (
    <div className="flex flex-col gap-2 sm:gap-3 lg:flex-row lg:items-center lg:justify-between">
      {/* Unified Chapter & Topic Search Bar */}
      <div className="relative flex-1 max-w-2xl">
        <label htmlFor="curriculum-search" className="sr-only">
          Search NCERT chapters, topics, or subjects
        </label>
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400 dark:text-slate-500"
            aria-hidden="true"
          />
          <input
            id="curriculum-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 180)}
            placeholder={
              isHi
                ? 'अध्याय, विषय या पुस्तक खोजें...'
                : 'Search NCERT chapters, subjects, or topics...'
            }
            className="w-full min-h-[40px] sm:min-h-[42px] rounded-xl border border-slate-200 bg-white pl-9 pr-9 py-1.5 text-base text-slate-900 placeholder:text-slate-400 transition-colors focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-400"
            autoComplete="off"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
              className="absolute right-2 flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Instant Ranked Search Results Panel */}
        {showResults && (
          <div
            role="region"
            aria-label="Search results"
            data-nosnippet="true"
            className="absolute left-0 right-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900"
          >
            {results.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {results.map((hit) => (
                  <li key={hit.chapterKey}>
                    <Link
                      href={hit.href}
                      className="flex items-center justify-between gap-2.5 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors"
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
              <div className="px-3.5 py-4 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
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

      {/* Language Medium Switcher (Shown only when Hindi medium has live published chapters or is active) */}
      {(hasHindiContent || isHi) && (
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Languages className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{isHi ? 'माध्यम:' : 'Medium:'}</span>
          </span>
          <div
            className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
            role="group"
            aria-label="Language medium filter"
          >
            <Link
              href="/en"
              prefetch={false}
              className={`min-h-[36px] inline-flex items-center rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                medium === 'en'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              English
            </Link>
            <Link
              href="/hi"
              prefetch={false}
              className={`min-h-[36px] inline-flex items-center rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                medium === 'hi'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              हिन्दी
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
