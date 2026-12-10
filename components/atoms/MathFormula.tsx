'use client';

import React, { useMemo } from 'react';
import { renderKatexToHtml } from '@/lib/content/math-markdown';

interface MathFormulaProps {
  latex: string;
  displayMode?: boolean;
  inlineContainer?: boolean;
  className?: string;
}

/**
 * Deterministic SSR + client KaTeX + mhchem renderer.
 * - Executes synchronously during SSR so search crawlers receive complete, zero-JS KaTeX HTML on byte 1.
 * - As a client leaf island, Next.js serializes only the compact `latex` prop (~25 bytes) into Flight
 *   payloads instead of double-escaping ~2.5 KB of rendered KaTeX markup per formula—keeping even
 *   the heaviest math chapters safely below Googlebot's 2 MB HTML cutoff.
 */
export function MathFormula({
  latex,
  displayMode = false,
  inlineContainer = false,
  className = '',
}: MathFormulaProps) {
  const html = useMemo(
    () => renderKatexToHtml(latex, displayMode, { output: 'html' }),
    [latex, displayMode],
  );
  if (!html) return null;

  const ariaLabel = latex.trim().replace(/\s+/g, ' ').slice(0, 180);

  if (displayMode) {
    if (inlineContainer) {
      return (
        <span
          role="math"
          aria-label={ariaLabel}
          className={`my-2 block max-w-full overflow-x-auto overflow-y-hidden py-1 text-slate-900 dark:text-slate-100 ${className}`}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }
    return (
      <div
        role="math"
        aria-label={ariaLabel}
        className={`max-w-full overflow-x-auto overflow-y-hidden py-1 text-slate-900 dark:text-slate-100 ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      role="math"
      aria-label={ariaLabel}
      className={`text-slate-900 dark:text-slate-100 ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
