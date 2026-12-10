'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { BookOpen, Home, RotateCcw } from 'lucide-react';

/**
 * Non-destructive Next.js route error boundary.
 * - Never forces full page reloads or displays a "Refresh Needed" barrier.
 * - Attempts one silent in-place React tree recovery via `reset()` for transient glitches.
 * - Provides calm, accessible navigation links if a route truly cannot render.
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const autoRecoveredRef = useRef(false);

  useEffect(() => {
    console.error('Application route error:', error);
    if (!autoRecoveredRef.current) {
      autoRecoveredRef.current = true;
      const timer = window.setTimeout(() => {
        reset();
      }, 120);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [error, reset]);

  return (
    <main className="mx-auto my-14 max-w-md px-4 text-center">
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h1 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
          Unable to Display This Section
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          This study view hit a temporary hiccup. Your saved chapters and progress remain intact.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Try Again</span>
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Home</span>
          </Link>
          <Link
            href="/explore"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            <span>Explore</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
