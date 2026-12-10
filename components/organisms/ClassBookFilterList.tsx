'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { GeneratedEmblem } from '@/components/atoms/GeneratedEmblem';
import { buildBookUrl } from '@/lib/i18n/languages';
import type { BookDTO, MediumId } from '@/lib/types/curriculum';

interface ClassBookFilterListProps {
  medium: MediumId;
  classSlug: string;
  subjects: string[];
  books: BookDTO[];
}

export function ClassBookFilterList({
  medium,
  classSlug,
  subjects,
  books,
}: ClassBookFilterListProps) {
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const isHi = medium === 'hi';

  const filteredBooks = useMemo(() => {
    if (selectedSubject === 'ALL') return books;
    return books.filter((book) => book.subjectName === selectedSubject);
  }, [books, selectedSubject]);

  return (
    <section aria-labelledby="books-heading" className="mt-4 sm:mt-6">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="books-heading" className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
            {isHi ? 'NCERT पाठ्यपुस्तकें' : 'NCERT Textbooks'}
          </h2>
          <p className="sr-only">
            {isHi
              ? 'अध्याय सूची, नोट्स और हल देखने के लिए पुस्तक चुनें।'
              : 'Select a textbook to explore its sequential chapter syllabus, notes, and MCQ quizzes.'}
          </p>
        </div>

        {/* Client-side subject filter buttons (zero URL facet crawl traps) */}
        <div
          role="group"
          aria-label="Filter textbooks by subject"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap"
        >
          <button
            type="button"
            onClick={() => setSelectedSubject('ALL')}
            aria-pressed={selectedSubject === 'ALL'}
            className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              selectedSubject === 'ALL'
                ? 'bg-slate-900 text-white dark:bg-indigo-500 dark:text-slate-950'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {isHi ? 'सभी' : 'All'} ({books.length})
          </button>

          {subjects.map((subject) => {
            const active = selectedSubject === subject;
            return (
              <button
                key={subject}
                type="button"
                onClick={() => setSelectedSubject(subject)}
                aria-pressed={active}
                className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-indigo-500 dark:text-slate-950'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {subject}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dense Book List View */}
      <div className="mt-2.5 sm:mt-3.5 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/70 overflow-hidden">
        {filteredBooks.map((book) => (
          <Link
            key={book.id}
            href={buildBookUrl(classSlug, book.slug, book.medium)}
            className="group flex items-center justify-between gap-2.5 sm:gap-4 p-2.5 sm:p-3.5 transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/50"
          >
            <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
              <GeneratedEmblem
                emblem={book.emblem}
                size="md"
                label={`${book.title} emblem`}
              />
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-sm sm:text-base font-semibold leading-snug text-slate-900 dark:text-slate-100 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors truncate">
                  {book.title}
                </h3>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-indigo-700 dark:text-indigo-300">
                    {book.subjectName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">{book.ncertCode}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-slate-700 dark:text-slate-300">
                    {book.chapterCount} {isHi ? 'अध्याय' : book.chapterCount === 1 ? 'Ch' : 'Chs'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-indigo-700 dark:text-indigo-300 font-medium">
                    {book.quizCount} {isHi ? 'MCQ' : 'MCQs'}
                  </span>
                </div>
                <p className="sr-only">{book.description}</p>
              </div>
            </div>

            <span className="inline-flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors group-hover:border-indigo-300 group-hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:group-hover:border-indigo-600 dark:group-hover:text-indigo-300">
              <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
