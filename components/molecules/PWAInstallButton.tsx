'use client';

import React from 'react';
import { Check, Compass, Download, ExternalLink, Loader2 } from 'lucide-react';
import { usePWAInstall } from '@/components/providers/PWAInstallProvider';
import type { MediumId } from '@/lib/types/curriculum';

interface PWAInstallButtonProps {
  medium?: MediumId;
}

export function PWAInstallButton({ medium = 'en' }: PWAInstallButtonProps) {
  const { state, handlePrimaryAction } = usePWAInstall();
  const { status, progress } = state;
  const isHi = medium === 'hi';

  // Zero FOUC: remain unrendered until resolved, and stay hidden in standalone/unsupported modes
  if (status === 'HIDDEN') {
    return null;
  }

  const isInstalling = status === 'INSTALLING';
  const isInstalled = status === 'INSTALLED';
  const isOpenApp = status === 'OPEN_APP';
  const isInApp = status === 'IN_APP_BROWSER';

  let variantClasses =
    'bg-indigo-600 text-white hover:bg-indigo-700 border-indigo-600 dark:bg-indigo-500 dark:text-slate-950 dark:border-indigo-500 dark:hover:bg-indigo-400';

  if (isInstalling) {
    variantClasses =
      'bg-slate-800 text-white border-slate-700 cursor-wait dark:bg-slate-900 dark:border-slate-700';
  } else if (isInstalled) {
    variantClasses =
      'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:text-slate-950 dark:border-emerald-500';
  } else if (isOpenApp) {
    variantClasses =
      'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200 dark:border-indigo-500/40 dark:hover:bg-indigo-500/25';
  } else if (isInApp) {
    variantClasses =
      'bg-teal-700 text-white border-teal-700 hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950 dark:border-teal-500 dark:hover:bg-teal-400';
  }

  let ariaLabel = isHi ? 'NCERT+ ऐप इंस्टॉल करें' : 'Install NCERT+ Studio app';
  if (isInstalling) {
    ariaLabel = isHi ? `ऐप इंस्टॉल हो रहा है ${progress}%` : `Installing app, ${progress} percent`;
  } else if (isInstalled) {
    ariaLabel = isHi ? 'ऐप सफलतापूर्वक इंस्टॉल हो गया' : 'App installed on Home Screen';
  } else if (isOpenApp) {
    ariaLabel = isHi ? 'इंस्टॉल किया गया ऐप खोलें' : 'Open installed NCERT+ Studio app';
  } else if (isInApp) {
    ariaLabel = isHi ? 'ऐप इंस्टॉल करने के लिए ब्राउज़र में खोलें' : 'Open in browser to install app';
  }

  return (
    <button
      type="button"
      onClick={() => handlePrimaryAction(isHi)}
      disabled={isInstalling || isInstalled}
      aria-live="polite"
      aria-label={ariaLabel}
      className={`relative overflow-hidden inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-colors active:scale-[0.97] whitespace-nowrap shrink-0 ${variantClasses}`}
    >
      {/* GPU-composited progress fill track during WebAPK / OS installation */}
      {isInstalling && (
        <span
          aria-hidden="true"
          className="absolute inset-0 origin-left bg-indigo-500/85 transition-transform duration-300 ease-out"
          style={{ transform: `scaleX(${Math.max(0.08, Math.min(1, progress / 100))})` }}
        />
      )}

      <span className="relative z-10 inline-flex items-center gap-1.5">
        {isInstalling ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
            <span className="font-mono-num">
              {isHi ? `${progress}%` : `${progress}%`}
            </span>
          </>
        ) : isInstalled ? (
          <>
            <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{isHi ? 'इंस्टॉल हो गया' : 'Installed'}</span>
          </>
        ) : isOpenApp ? (
          <>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{isHi ? 'ऐप खोलें' : 'Open App'}</span>
          </>
        ) : isInApp ? (
          <>
            <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{isHi ? 'ऐप पाएं' : 'Get App'}</span>
          </>
        ) : (
          <>
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">{isHi ? 'इंस्टॉल' : 'Install'}</span>
            <span className="hidden sm:inline">{isHi ? 'अभी इंस्टॉल करें' : 'Install Now'}</span>
          </>
        )}
      </span>
    </button>
  );
}
