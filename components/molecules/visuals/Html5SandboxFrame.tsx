import React from 'react';
import { RichAcademicText } from '@/components/atoms/RichAcademicText';

interface Html5SandboxFrameProps {
  id: string;
  title: string;
  caption?: string;
  height: number;
  data: string;
}

/**
 * Builds a strictly isolated self-contained HTML5 document for `srcDoc` rendering.
 * Enforces an airtight Content-Security-Policy blocking external fetches, framing, or exfiltration.
 */
function buildSandboxedHtmlDoc(rawFragment: string): string {
  const hasFullDoc = /<!doctype\s+html|<html\b/i.test(rawFragment);
  const cspMeta =
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; font-src data:;">';

  if (hasFullDoc) {
    if (/<head\b[^>]*>/i.test(rawFragment)) {
      return rawFragment.replace(/<head\b[^>]*>/i, (match) => `${match}${cspMeta}`);
    }
    return `<!doctype html><html><head><meta charset="utf-8">${cspMeta}</head><body>${rawFragment}</body></html>`;
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${cspMeta}
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 8px;
    width: 100%;
    height: 100%;
    overflow: auto;
    font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    background: #ffffff;
    color: #0f172a;
  }
</style>
</head>
<body>${rawFragment}</body>
</html>`;
}

/**
 * Renders an untrusted/stored interactive HTML5 visual inside a strictly sandboxed iframe
 * (`sandbox="allow-scripts"` — opaque origin, zero access to cookies, storage, or parent DOM)
 * with explicit numeric `height` to guarantee CLS = 0.
 */
export function Html5SandboxFrame({
  id,
  title,
  caption,
  height,
  data,
}: Html5SandboxFrameProps) {
  const safeHeight = Math.min(Math.max(Math.round(height || 260), 120), 800);
  const srcDoc = buildSandboxedHtmlDoc(data);

  return (
    <figure
      id={id}
      className="scroll-mt-28 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70"
    >
      {title && (
        <p className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
          <RichAcademicText text={title} />
        </p>
      )}
      <div className="mt-3 overflow-hidden rounded-lg border border-slate-200/80 bg-white dark:border-slate-700">
        <iframe
          title={title || 'Interactive Visual'}
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          height={safeHeight}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="block w-full border-0 bg-white"
        />
      </div>
      {caption && (
        <figcaption className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          <RichAcademicText text={caption} />
        </figcaption>
      )}
    </figure>
  );
}
