import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { GeneratedEmblem } from '@/components/atoms/GeneratedEmblem';
import type { ClassDTO, MediumId } from '@/lib/types/curriculum';

interface ClassCardProps {
  medium: MediumId;
  classItem: ClassDTO;
}

export function ClassCard({ medium, classItem }: ClassCardProps) {
  const isHi = medium === 'hi';
  return (
    <Link
      href={`/${medium}/${classItem.slug}`}
      className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-all duration-150 hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-indigo-700"
    >
      <div>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <GeneratedEmblem
              emblem={classItem.emblem}
              size="md"
              label={`${classItem.name} emblem`}
            />
            <div className="min-w-0">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors truncate">
                {classItem.name}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                {classItem.subjects.join(' · ')}
              </p>
            </div>
          </div>
          <ArrowUpRight
            className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-indigo-600 dark:group-hover:text-indigo-400"
            aria-hidden="true"
          />
        </div>

        <p className="mt-3.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-2">
          {classItem.tagline}
        </p>
      </div>

      <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
        <span className="font-mono-num">
          {classItem.bookCount} {isHi ? 'पुस्तकें' : classItem.bookCount === 1 ? 'Book' : 'Books'}
          <span className="mx-1.5 text-slate-300 dark:text-slate-700" aria-hidden="true">
            ·
          </span>
          {classItem.chapterCount}{' '}
          {isHi ? 'अध्याय' : classItem.chapterCount === 1 ? 'Chapter' : 'Chapters'}
        </span>
        <span className="font-mono-num text-indigo-700 dark:text-indigo-300 font-medium">
          {classItem.quizCount} {isHi ? 'क्विज़' : 'MCQs'}
        </span>
      </div>
    </Link>
  );
}
