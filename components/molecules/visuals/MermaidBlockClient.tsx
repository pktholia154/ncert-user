'use client';

import React, { useEffect, useId, useState, useSyncExternalStore } from 'react';
import { ArrowDown } from 'lucide-react';
import type { MermaidLayerNode } from '@/lib/content/mermaid-fallback';

interface MermaidBlockClientProps {
  data: string;
  title: string;
  fallbackLayers: MermaidLayerNode[][];
}

function subscribeDarkTheme(onStoreChange: () => void): () => void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') {
    return () => {};
  }
  const observer = new MutationObserver(onStoreChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
  return () => observer.disconnect();
}

function getDarkThemeSnapshot(): boolean {
  return (
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('dark')
  );
}

/**
 * Progressive Mermaid diagram renderer:
 * - Renders the structured semantic concept map synchronously on SSR byte 1 (100% crawlable).
 * - Upgrades on client hydration to a real `mermaid` SVG diagram with `securityLevel: 'strict'`.
 * - Uses fixed min-height container to prevent layout shift and falls back cleanly on parse error.
 */
export function MermaidBlockClient({
  data,
  title,
  fallbackLayers,
}: MermaidBlockClientProps) {
  const reactId = useId();
  const renderId = `mmd-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [svgHtml, setSvgHtml] = useState<string | null>(null);
  const isDark = useSyncExternalStore(
    subscribeDarkTheme,
    getDarkThemeSnapshot,
    () => false,
  );

  useEffect(() => {
    let cancelled = false;

    async function renderMermaid() {
      if (!data.trim()) return;
      try {
        const mod = await import('mermaid');
        const mermaid =
          mod.default ??
          (globalThis as unknown as { mermaid?: typeof mod.default }).mermaid;
        if (cancelled || !mermaid) return;

        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: isDark ? 'dark' : 'default',
          flowchart: {
            useMaxWidth: true,
            htmlLabels: false,
            curve: 'basis',
          },
          fontFamily: 'var(--font-body), system-ui, sans-serif',
        });

        const uniqueId = `${renderId}-${isDark ? 'd' : 'l'}`;
        const { svg } = await mermaid.render(uniqueId, data.trim());
        if (!cancelled && svg) {
          setSvgHtml(svg);
        }
      } catch {
        // Keep clean structured semantic fallback on any Mermaid syntax error
        if (!cancelled) setSvgHtml(null);
      }
    }

    renderMermaid();
    return () => {
      cancelled = true;
    };
  }, [data, isDark, renderId]);

  if (svgHtml) {
    return (
      <div className="mt-3 min-h-[220px] w-full overflow-x-auto rounded-lg border border-slate-200/80 bg-slate-50/60 p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-950/50">
        <div
          role="img"
          aria-label={title}
          className="flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
          dangerouslySetInnerHTML={{ __html: svgHtml }}
        />
      </div>
    );
  }

  // SSR Byte-1 Semantic Concept Map (also serves as graceful fallback)
  return (
    <div className="mt-3 min-h-[220px] rounded-lg border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
      {fallbackLayers.length > 0 ? (
        <div className="space-y-3">
          {fallbackLayers.map((layer, lIdx) => (
            <div key={lIdx} className="space-y-2">
              {lIdx > 0 && (
                <div className="flex justify-center text-slate-400" aria-hidden="true">
                  <ArrowDown className="h-3.5 w-3.5" />
                </div>
              )}
              <div
                className={`grid gap-2.5 ${
                  layer.length === 1
                    ? 'grid-cols-1 max-w-md mx-auto'
                    : layer.length === 2
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                }`}
              >
                {layer.map((node) => (
                  <div
                    key={node.id}
                    className={`rounded-lg border px-3 py-2.5 text-center ${
                      lIdx === 0
                        ? 'border-indigo-300 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500 dark:text-slate-950'
                        : lIdx === 1
                          ? 'border-indigo-200 bg-indigo-50/80 text-indigo-950 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-100'
                          : 'border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    {lIdx >= 1 && node.parentLabel && (
                      <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate mb-0.5">
                        {node.parentLabel}
                      </p>
                    )}
                    <p className="text-xs font-semibold leading-snug">{node.label}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <pre className="overflow-x-auto text-xs text-slate-700 dark:text-slate-300">
          {data}
        </pre>
      )}
    </div>
  );
}
