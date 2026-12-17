'use client';

import React, { useEffect } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Cloud,
  Flame,
  LogIn,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import type { MediumId } from '@/lib/i18n/languages';

interface AuthRequiredModalProps {
  medium: MediumId;
}

export function AuthRequiredModal({ medium }: AuthRequiredModalProps) {
  const isHi = medium === 'hi';
  const {
    authPrompt,
    actionToast,
    signingIn,
    authError,
    signInWithGoogle,
    closeAuthPrompt,
    dismissActionToast,
  } = useStudyApp();

  useEffect(() => {
    if (!authPrompt.open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthPrompt();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authPrompt.open, closeAuthPrompt]);

  const titleByKind = {
    bookmark: isHi
      ? 'अध्याय सहेजने के लिए साइन इन करें'
      : 'Sign in to Save Chapters',
    progress: isHi
      ? 'प्रगति सहेजने के लिए साइन इन करें'
      : 'Sign in to Track Chapter Progress',
    quiz: isHi
      ? 'क्विज़ परिणाम सहेजने के लिए साइन इन करें'
      : 'Sign in to Save Your Quiz Score',
    goal: isHi
      ? 'अध्ययन लक्ष्य सिंक करने के लिए साइन इन करें'
      : 'Sign in to Sync Study Goals',
  }[authPrompt.actionKind];

  const subtitleByKind = {
    bookmark: isHi
      ? 'Google से साइन इन करें ताकि आपके सहेजे गए अध्याय, प्राथमिकताएँ और अध्ययन प्रगति हर डिवाइस पर सुरक्षित रहें।'
      : 'Sign in with Google to save chapters and keep your bookmarks, streaks, and reading progress synced across all devices.',
    progress: isHi
      ? 'पूर्ण किए गए अध्याय और दैनिक स्ट्रीक को अपने खाते में सुरक्षित रखने के लिए साइन इन करें।'
      : 'Sign in with Google to record completed chapters, study streaks, and syllabus analytics securely in your account.',
    quiz: isHi
      ? 'अपना क्विज़ स्कोर, सटीकता ट्रेंड और अध्ययन स्ट्रीक अपने खाते में सिंक करने के लिए साइन इन करें।'
      : 'Sign in with Google to save this quiz result, update your streak, and view accuracy trends across devices.',
    goal: isHi
      ? 'अपने दैनिक लक्ष्य और कक्षा विश्लेषण को हर डिवाइस पर सिंक रखने के लिए साइन इन करें।'
      : 'Sign in with Google to save your daily learning target and class analytics across devices.',
  }[authPrompt.actionKind];

  return (
    <>
      {authPrompt.open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-required-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-3 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !signingIn) {
              closeAuthPrompt();
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-300">
                  <Bookmark className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="auth-required-title"
                    className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug"
                  >
                    {titleByKind}
                  </h2>
                  {authPrompt.itemTitle && (
                    <p className="mt-0.5 text-xs font-medium text-indigo-700 dark:text-indigo-300 line-clamp-1">
                      {authPrompt.itemTitle}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={closeAuthPrompt}
                disabled={signingIn}
                aria-label="Close sign-in prompt"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {subtitleByKind}
            </p>

            <ul className="mt-3.5 space-y-2 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
              <li className="flex items-center gap-2">
                <Cloud className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                <span>
                  {isHi
                    ? 'फ़ोन, टैबलेट और लैपटॉप पर स्वतः सिंक'
                    : 'Automatic sync across phone, tablet, and desktop'}
                </span>
              </li>
              <li className="flex items-center gap-2">
                <Flame className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                <span>
                  {isHi
                    ? 'अध्ययन स्ट्रीक, अध्याय प्रगति और क्विज़ विश्लेषण'
                    : 'Track real study streaks, chapter progress & quiz mastery'}
                </span>
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>
                  {isHi
                    ? 'आपका डेटा केवल आपके Google खाते के लिए निजी है'
                    : 'Private and safely linked only to your Google account'}
                </span>
              </li>
            </ul>

            {authError && (
              <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {authError}
              </p>
            )}

            <div className="mt-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeAuthPrompt}
                disabled={signingIn}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {isHi ? 'अभी नहीं' : 'Not now'}
              </button>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                disabled={signingIn}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-60 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400"
              >
                <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {signingIn
                    ? isHi
                      ? 'साइन इन हो रहा है...'
                      : 'Signing in...'
                    : isHi
                      ? 'Google से साइन इन करें'
                      : 'Continue with Google'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {actionToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl border border-emerald-200 bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white shadow-lg dark:border-emerald-700/60 dark:bg-slate-800 max-w-[92vw]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <span className="truncate">{actionToast}</span>
          <button
            type="button"
            onClick={dismissActionToast}
            aria-label="Dismiss notification"
            className="ml-1 text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
