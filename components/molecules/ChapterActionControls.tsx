'use client';

import React from 'react';
import { Bookmark, BookmarkCheck, CheckCircle2 } from 'lucide-react';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import type { ContentMedium } from '@/lib/types/curriculum';

interface ChapterActionControlsProps {
  chapterKey: string;
  title: string;
  href: string;
  subjectName: string;
  className: string;
  medium: ContentMedium;
  compact?: boolean;
}

/**
 * Atomic client leaf island for chapter rows:
 * - Shows a clear green tick label when the chapter is currently/recently read or completed.
 * - Provides a one-tap Bookmark toggle synced to Saved & Firestore.
 */
export function ChapterActionControls({
  chapterKey,
  title,
  href,
  subjectName,
  className,
  medium,
  compact = false,
}: ChapterActionControlsProps) {
  const { isBookmarked, toggleBookmark, getChapterReadingStatus } = useStudyApp();
  const isHi = medium === 'hi';
  const saved = isBookmarked(chapterKey);
  const reading = getChapterReadingStatus(chapterKey);

  const showGreenTick = reading.status !== 'none';
  const tickLabel =
    reading.status === 'completed'
      ? isHi
        ? 'पूर्ण'
        : 'Done'
      : reading.isCurrent
        ? isHi
          ? 'पढ़ रहे हैं'
          : 'Reading'
        : isHi
          ? 'हाल में पढ़ा'
          : 'Recent';

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      {showGreenTick && (
        <span
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap"
          title={
            reading.status === 'completed'
              ? 'Chapter completed'
              : `Recently read (${reading.percentComplete}%)`
          }
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>{tickLabel}</span>
        </span>
      )}

      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          void toggleBookmark({
            chapterKey,
            title,
            href,
            subjectName,
            className,
          });
        }}
        aria-pressed={saved}
        aria-label={saved ? `Remove ${title} from Saved` : `Save ${title} to Saved`}
        className={`inline-flex items-center justify-center gap-1 rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[34px] min-w-[34px] px-2 py-1 text-[11px]' : 'min-h-[36px] min-w-[36px] px-2.5 py-1 text-xs'
        } font-medium ${
          saved
            ? 'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
        }`}
      >
        {saved ? (
          <BookmarkCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        )}
        <span className="hidden sm:inline">{saved ? (isHi ? 'सहेजा' : 'Saved') : isHi ? 'सहेजें' : 'Save'}</span>
      </button>
    </div>
  );
}
