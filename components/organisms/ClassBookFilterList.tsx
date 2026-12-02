'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { GeneratedEmblem } from '@/components/atoms/GeneratedEmblem';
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
    <section aria-labelledby="books-heading" className="mt-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="books-heading" className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            {isHi ? 'NCERT पाठ्यपुस्तकें' : 'NCERT Textbooks'}
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            {isHi
              ? 'अध्याय सूची, नोट्स और हल देखने के लिए पुस्तक चुनें।'
              : 'Select a textbook to explore its sequential chapter syllabus, notes, and MCQ quizzes.'}
          </p>
        </div>

        {/* Client-side subject filter buttons (zero URL facet crawl traps) */}
        <div
          role="group"
          aria-label="Filter textbooks by subject"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => setSelectedSubject('ALL')}
            aria-pressed={selectedSubject === 'ALL'}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              selectedSubject === 'ALL'
                ? 'bg-slate-900 text-white dark:bg-indigo-500 dark:text-slate-950'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {isHi ? 'सभी विषय' : 'All Subjects'} ({books.length})
          </button>

          {subjects.map((subject) => {
            const active = selectedSubject === subject;
            return (
              <button
                key={subject}
                type="button"
                onClick={() => setSelectedSubject(subject)}
                aria-pressed={active}
                className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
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

      {/* Clean Book List View */}
      <div className="mt-5 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/70 overflow-hidden">
        {filteredBooks.map((book) => (
          <Link
            key={book.id}
            href={`/${medium}/${classSlug}/${book.slug}`}
            className="group flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between transition-colors hover:bg-slate-50/90 dark:hover:bg-slate-800/50"
          >
            <div className="flex items-start gap-4 min-w-0">
              <GeneratedEmblem
                emblem={book.emblem}
                size="md"
                label={`${book.title} emblem`}
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-indigo-700 dark:text-indigo-300">
                    {book.subjectName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">{book.ncertCode}</span>
                </div>
                <h3 className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors">
                  {book.title}
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 max-w-2xl line-clamp-2">
                  {book.description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0 pl-16 sm:pl-0">
              <div className="text-left sm:text-right font-mono-num">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {book.chapterCount} {isHi ? 'अध्याय' : book.chapterCount === 1 ? 'Chapter' : 'Chapters'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {book.quizCount} {isHi ? 'प्रश्न' : 'MCQs'}
                </p>
              </div>
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors group-hover:border-indigo-300 group-hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:group-hover:border-indigo-600 dark:group-hover:text-indigo-300">
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
