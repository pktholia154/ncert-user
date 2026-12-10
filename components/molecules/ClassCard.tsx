import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { GeneratedEmblem } from '@/components/atoms/GeneratedEmblem';
import { buildClassUrl } from '@/lib/i18n/languages';
import type { ClassDTO, MediumId } from '@/lib/types/curriculum';

interface ClassCardProps {
  medium: MediumId;
  classItem: ClassDTO;
}

export function ClassCard({ medium, classItem }: ClassCardProps) {
  const isHi = medium === 'hi';
  return (
    <Link
      href={buildClassUrl(classItem.slug, medium)}
      className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 transition-all duration-150 hover:border-indigo-300 hover:shadow-xs dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-indigo-700"
    >
      <GeneratedEmblem
        emblem={classItem.emblem}
        size="md"
        label={`${classItem.name} emblem`}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-[15px] sm:text-base font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors truncate">
            {classItem.name}
          </h3>
          <ArrowUpRight
            className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-indigo-600 dark:group-hover:text-indigo-400"
            aria-hidden="true"
          />
        </div>
        <p className="mt-0.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
          {classItem.subjects.join(' · ')}
        </p>
        <p className="sr-only">{classItem.tagline}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] font-mono-num text-slate-600 dark:text-slate-400">
          <span>
            {classItem.bookCount} {isHi ? 'पुस्तकें' : classItem.bookCount === 1 ? 'Book' : 'Books'}
          </span>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
            ·
          </span>
          <span>
            {classItem.chapterCount}{' '}
            {isHi ? 'अध्याय' : classItem.chapterCount === 1 ? 'Ch' : 'Chs'}
          </span>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
            ·
          </span>
          <span className="text-indigo-700 dark:text-indigo-300 font-semibold">
            {classItem.quizCount} {isHi ? 'क्विज़' : 'MCQs'}
          </span>
        </div>
      </div>
    </Link>
  );
}
