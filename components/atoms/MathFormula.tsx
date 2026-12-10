import React from 'react';
import { renderKatexToHtml } from '@/lib/content/math-markdown';

interface MathFormulaProps {
  latex: string;
  displayMode?: boolean;
  inlineContainer?: boolean;
  className?: string;
}

/**
 * Deterministic server & client KaTeX + mhchem renderer.
 * Uses compact `html` output with an accessible `role="math"` label so math-heavy
 * NCERT chapters render crisply on byte 1 while staying far below Googlebot's 2 MB HTML cutoff.
 */
export function MathFormula({
  latex,
  displayMode = false,
  inlineContainer = false,
  className = '',
}: MathFormulaProps) {
  const html = renderKatexToHtml(latex, displayMode, { output: 'html' });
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
