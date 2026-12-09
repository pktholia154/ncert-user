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
 * Emits accessible MathML + HTML synchronously on SSR byte 1 with horizontal scroll protection.
 */
export function MathFormula({
  latex,
  displayMode = false,
  inlineContainer = false,
  className = '',
}: MathFormulaProps) {
  const html = renderKatexToHtml(latex, displayMode);
  if (!html) return null;

  if (displayMode) {
    if (inlineContainer) {
      return (
        <span
          className={`my-2 block max-w-full overflow-x-auto overflow-y-hidden py-1 text-slate-900 dark:text-slate-100 ${className}`}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }
    return (
      <div
        className={`max-w-full overflow-x-auto overflow-y-hidden py-1 text-slate-900 dark:text-slate-100 ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <span
      className={`text-slate-900 dark:text-slate-100 ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
