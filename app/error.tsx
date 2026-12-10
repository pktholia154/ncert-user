'use client';

import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  forceCleanWorkspaceReload,
  isVersionOrChunkError,
  triggerSeamlessVersionReload,
} from '@/lib/pwa/version-recovery';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [updatingVersion, setUpdatingVersion] = useState(false);

  useEffect(() => {
    console.error('Application route error:', error);
    if (isVersionOrChunkError(error)) {
      let active = true;
      queueMicrotask(() => {
        if (active) setUpdatingVersion(true);
      });
      void triggerSeamlessVersionReload().then((reloaded) => {
        if (!reloaded && active) {
          setUpdatingVersion(false);
        }
      });
      return () => {
        active = false;
      };
    }
    return undefined;
  }, [error]);

  if (updatingVersion) {
    return (
      <main className="mx-auto my-16 max-w-md px-4 text-center">
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <RefreshCw
            className="mx-auto h-6 w-6 animate-spin text-indigo-600 dark:text-indigo-400"
            aria-hidden="true"
          />
          <h1 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
            Loading latest version
          </h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Refreshing your workspace seamlessly. Your saved study progress stays intact.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto my-16 max-w-md px-4 text-center">
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h1 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
          Workspace Refresh Needed
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          A new app update or temporary loading hiccup interrupted this screen. Your offline
          bookmarks and progress are safe.
        </p>
        <div className="mt-4 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => void forceCleanWorkspaceReload()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Refresh &amp; Continue</span>
          </button>
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            Try Again
          </button>
        </div>
      </div>
    </main>
  );
}
