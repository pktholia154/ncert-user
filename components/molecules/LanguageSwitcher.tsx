'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Check, Languages } from 'lucide-react';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import {
  DEFAULT_LANG,
  NIL_MEDIUM,
  SUPPORTED_MEDIUMS,
  getLanguageMeta,
  resolveLanguageSwitchTarget,
  type MediumId,
  type PageLanguageContext,
} from '@/lib/i18n/languages';

interface LanguageSwitcherProps {
  initialMedium: MediumId;
  initialAvailableMediums?: MediumId[];
  pageContext?: PageLanguageContext;
}

/**
 * Global Top-Bar Language Switcher (0 Firestore reads):
 * - Populated exclusively from CDN-cached `/api/catalog` + SSR `availableMediums` (always includes 'en', NEVER 'nil').
 * - Saves `localStorage.setItem('ncert_lang', nextLang)`.
 * - Home / Explore / Saved / Profile / Class Hub -> clean medium hub URL (`/class-10` <-> `/hi/class-10`).
 * - `medium === 'nil'` chapter/book -> stays on page and updates nav/breadcrumbs/search locally via `matchesLang`.
 * - Non-`nil` chapter -> navigates to sibling `conceptKey + nextLang` URL if present, else `/${nextLang}/${classSlug}`.
 */
export function LanguageSwitcher({
  initialMedium,
  initialAvailableMediums,
  pageContext,
}: LanguageSwitcherProps) {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const { activeLang, langHydrated, setActiveLang, catalog, availableMediums } = useStudyApp();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isNilPage = pageContext?.contentMedium === NIL_MEDIUM;
  const displayedLang: MediumId = isNilPage && langHydrated ? activeLang : initialMedium;
  const currentMeta = getLanguageMeta(displayedLang);

  // Merge published mediums from SSR & edge-cached catalog manifest (never 'nil', always includes 'en')
  const mediumOptions = useMemo<MediumId[]>(() => {
    const published = new Set<MediumId>([DEFAULT_LANG, displayedLang]);
    for (const m of initialAvailableMediums ?? []) {
      published.add(m);
    }
    for (const m of availableMediums) {
      published.add(m);
    }
    return SUPPORTED_MEDIUMS.filter((m) => published.has(m));
  }, [availableMediums, displayedLang, initialAvailableMediums]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelectLanguage = (nextLang: MediumId) => {
    setOpen(false);
    setActiveLang(nextLang);

    const ctx: PageLanguageContext = pageContext ?? {
      kind: 'home',
      routeMedium: initialMedium,
      contentMedium: initialMedium,
    };

    const resolution = resolveLanguageSwitchTarget(nextLang, ctx, catalog);
    if (resolution.stayOnPage || !resolution.navigateTo) {
      return;
    }

    if (resolution.navigateTo !== pathname) {
      router.push(resolution.navigateTo);
    }
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={`Study language: ${currentMeta.nativeLabel}`}
        aria-label={`Study language: ${currentMeta.label}. Switch language medium`}
        className="relative inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 after:absolute after:-inset-1 after:content-['']"
      >
        <Languages className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Select study medium"
          data-nosnippet="true"
          className="absolute right-0 top-full z-50 mt-1.5 min-w-[176px] overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Study Medium
          </div>
          {mediumOptions.map((code) => {
            const meta = getLanguageMeta(code);
            const selected = code === displayedLang;
            return (
              <button
                key={code}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => handleSelectLanguage(code)}
                className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors ${
                  selected
                    ? 'bg-indigo-50/80 font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex flex-col min-w-0">
                  <span className="truncate">{meta.nativeLabel}</span>
                  {meta.nativeLabel !== meta.label && (
                    <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400 truncate">
                      {meta.label}
                    </span>
                  )}
                </span>
                {selected && (
                  <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                )}
              </button>
            );
          })}

          {mediumOptions.length === 1 && (
            <p className="border-t border-slate-100 px-3 py-1.5 text-[10px] leading-snug text-slate-500 dark:border-slate-800 dark:text-slate-400">
              Regional mediums appear automatically as chapters publish.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
