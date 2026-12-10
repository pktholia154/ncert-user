'use client';

import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { useStudyApp } from '@/components/providers/StudyAppProvider';

interface FontSizeControlProps {
  className?: string;
}

/**
 * Minimal, zero-clutter segmented [- | Aa | +] font size adjuster for content pages.
 * Adjusts --reader-font-offset via CSS custom property (60fps, zero layout thrash)
 * and persists user preference across sessions.
 */
export function FontSizeControl({ className = '' }: FontSizeControlProps) {
  const {
    fontOffset,
    minFontOffset,
    maxFontOffset,
    increaseFont,
    decreaseFont,
    resetFont,
  } = useStudyApp();

  const atMin = fontOffset <= minFontOffset;
  const atMax = fontOffset >= maxFontOffset;
  const isModified = fontOffset !== 0;

  return (
    <div
      role="group"
      aria-label="Adjust page font size"
      className={`inline-flex h-8 items-center rounded-lg border bg-white dark:bg-slate-900 shrink-0 ${
        isModified
          ? 'border-indigo-300 dark:border-indigo-700'
          : 'border-slate-200 dark:border-slate-700'
      } ${className}`}
    >
      <button
        type="button"
        onClick={decreaseFont}
        disabled={atMin}
        title="Decrease font size"
        aria-label="Decrease font size"
        className="relative inline-flex h-full w-7 items-center justify-center rounded-l-[7px] text-slate-700 transition-colors hover:bg-slate-100 active:bg-slate-200 disabled:opacity-35 disabled:hover:bg-transparent dark:text-slate-200 dark:hover:bg-slate-800 after:absolute after:-inset-y-1.5 after:inset-x-0 after:content-['']"
      >
        <Minus className="h-3 w-3" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={resetFont}
        disabled={!isModified}
        title={isModified ? 'Reset font size to default' : 'Default font size'}
        aria-label={
          isModified
            ? `Font size ${fontOffset > 0 ? `+${fontOffset}` : fontOffset}px, tap to reset`
            : 'Default font size'
        }
        className={`relative inline-flex h-full min-w-[26px] items-center justify-center border-x border-slate-200/80 px-1 text-[11px] font-semibold transition-colors dark:border-slate-700/80 whitespace-nowrap shrink-0 after:absolute after:-inset-y-1.5 after:inset-x-0 after:content-[''] ${
          isModified
            ? 'bg-indigo-50/70 font-mono-num text-indigo-700 hover:bg-indigo-100/70 dark:bg-indigo-950/50 dark:text-indigo-300'
            : 'text-slate-500 dark:text-slate-400 cursor-default'
        }`}
      >
        {isModified ? (fontOffset > 0 ? `+${fontOffset}` : `${fontOffset}`) : 'Aa'}
      </button>

      <button
        type="button"
        onClick={increaseFont}
        disabled={atMax}
        title="Increase font size"
        aria-label="Increase font size"
        className="relative inline-flex h-full w-7 items-center justify-center rounded-r-[7px] text-slate-700 transition-colors hover:bg-slate-100 active:bg-slate-200 disabled:opacity-35 disabled:hover:bg-transparent dark:text-slate-200 dark:hover:bg-slate-800 after:absolute after:-inset-y-1.5 after:inset-x-0 after:content-['']"
      >
        <Plus className="h-3 w-3" aria-hidden="true" />
      </button>
    </div>
  );
}
