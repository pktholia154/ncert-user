'use client';

import React, { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';

interface SmilesBlockClientProps {
  smiles: string;
  title: string;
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
 * 2D chemistry molecular structure renderer using `smiles-drawer` (`SvgDrawer`).
 * Fixed container height (`h-[220px] sm:h-[250px]`) guarantees CLS = 0,
 * with SSR-visible canonical SMILES formula for crawlability and graceful fallback.
 */
export function SmilesBlockClient({ smiles, title }: SmilesBlockClientProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const reactId = useId();
  const svgId = `smiles-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [status, setStatus] = useState<'idle' | 'ready' | 'error'>('idle');
  const isDark = useSyncExternalStore(
    subscribeDarkTheme,
    getDarkThemeSnapshot,
    () => false,
  );

  useEffect(() => {
    let cancelled = false;

    async function drawMolecule() {
      const el = svgRef.current;
      if (!el || !smiles.trim()) return;
      try {
        const mod = await import('smiles-drawer');
        const SmilesDrawer = mod.default ?? mod;
        if (cancelled || !SmilesDrawer?.parse || !SmilesDrawer?.SvgDrawer) return;

        SmilesDrawer.parse(
          smiles.trim(),
          (tree) => {
            if (cancelled || !svgRef.current) return;
            try {
              const drawer = new SmilesDrawer.SvgDrawer({
                width: 380,
                height: 220,
                bondThickness: 1.6,
                bondLength: 18,
                fontSizeLarge: 11,
                fontSizeSmall: 7,
                padding: 20,
                compactDrawing: false,
              });
              drawer.draw(tree, svgRef.current, isDark ? 'dark' : 'light', false);
              setStatus('ready');
            } catch {
              if (!cancelled) setStatus('error');
            }
          },
          () => {
            if (!cancelled) setStatus('error');
          },
        );
      } catch {
        if (!cancelled) setStatus('error');
      }
    }

    drawMolecule();
    return () => {
      cancelled = true;
    };
  }, [smiles, isDark]);

  return (
    <div className="mt-3 flex h-[220px] sm:h-[250px] w-full flex-col items-center justify-center overflow-hidden rounded-lg border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/60">
      <svg
        ref={svgRef}
        id={svgId}
        role="img"
        aria-label={`${title} (${smiles})`}
        className={`max-h-[190px] sm:max-h-[220px] max-w-full ${
          status === 'ready' ? 'block' : 'hidden'
        }`}
      />
      {status !== 'ready' && (
        <div className="flex flex-col items-center justify-center gap-1.5 text-center px-3">
          <span className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            2D Molecular Structure (SMILES)
          </span>
          <code className="rounded bg-slate-100 px-2.5 py-1 font-mono-num text-sm font-semibold text-indigo-800 dark:bg-slate-800 dark:text-indigo-200">
            {smiles}
          </code>
        </div>
      )}
    </div>
  );
}
