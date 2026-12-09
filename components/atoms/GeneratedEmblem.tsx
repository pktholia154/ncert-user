import React from 'react';
import {
  Atom,
  BookOpen,
  Compass,
  Dna,
  FlaskConical,
  Globe2,
  Sigma,
  Triangle,
} from 'lucide-react';
import type { EmblemSpec } from '@/lib/types/curriculum';

const PALETTE_STYLES: Record<
  EmblemSpec['palette'],
  { surface: string; ring: string; ink: string }
> = {
  indigo: {
    surface: 'bg-gradient-to-br from-indigo-600 to-indigo-700 dark:from-indigo-500 dark:to-indigo-700',
    ring: 'border-indigo-700/70 dark:border-indigo-400/30',
    ink: 'text-white',
  },
  emerald: {
    surface: 'bg-gradient-to-br from-emerald-600 to-teal-700 dark:from-emerald-500 dark:to-teal-700',
    ring: 'border-emerald-700/70 dark:border-emerald-400/30',
    ink: 'text-white',
  },
  amber: {
    surface: 'bg-gradient-to-br from-amber-600 to-orange-700 dark:from-amber-500 dark:to-orange-700',
    ring: 'border-amber-700/70 dark:border-amber-400/30',
    ink: 'text-white',
  },
  sky: {
    surface: 'bg-gradient-to-br from-sky-600 to-blue-700 dark:from-sky-500 dark:to-blue-700',
    ring: 'border-sky-700/70 dark:border-sky-400/30',
    ink: 'text-white',
  },
  rose: {
    surface: 'bg-gradient-to-br from-rose-600 to-pink-700 dark:from-rose-500 dark:to-pink-700',
    ring: 'border-rose-700/70 dark:border-rose-400/30',
    ink: 'text-white',
  },
  violet: {
    surface: 'bg-gradient-to-br from-violet-600 to-purple-700 dark:from-violet-500 dark:to-purple-700',
    ring: 'border-violet-700/70 dark:border-violet-400/30',
    ink: 'text-white',
  },
  teal: {
    surface: 'bg-gradient-to-br from-teal-600 to-cyan-700 dark:from-teal-500 dark:to-cyan-700',
    ring: 'border-teal-700/70 dark:border-teal-400/30',
    ink: 'text-white',
  },
  slate: {
    surface: 'bg-gradient-to-br from-slate-700 to-slate-800 dark:from-slate-600 dark:to-slate-800',
    ring: 'border-slate-800/70 dark:border-slate-500/30',
    ink: 'text-white',
  },
};

function renderMotifIcon(motif: EmblemSpec['motif'], className: string) {
  switch (motif) {
    case 'formula':
      return <Sigma className={className} aria-hidden="true" />;
    case 'atom':
      return <Atom className={className} aria-hidden="true" />;
    case 'globe':
      return <Globe2 className={className} aria-hidden="true" />;
    case 'book':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'compass':
      return <Compass className={className} aria-hidden="true" />;
    case 'dna':
      return <Dna className={className} aria-hidden="true" />;
    case 'prism':
      return <Triangle className={className} aria-hidden="true" />;
    case 'flask':
      return <FlaskConical className={className} aria-hidden="true" />;
  }
}

interface GeneratedEmblemProps {
  emblem: EmblemSpec;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
}

/**
 * Deterministic vector & typographic emblem (zero raster images).
 */
export function GeneratedEmblem({ emblem, size = 'md', label }: GeneratedEmblemProps) {
  const style = PALETTE_STYLES[emblem.palette] ?? PALETTE_STYLES.indigo;
  const dimensions =
    size === 'sm'
      ? 'h-8 w-8 rounded-lg'
      : size === 'lg'
        ? 'h-11 w-11 sm:h-12 sm:w-12 rounded-xl'
        : 'h-10 w-10 sm:h-11 sm:w-11 rounded-lg';

  const codeSize =
    size === 'sm' ? 'text-[11px]' : size === 'lg' ? 'text-sm sm:text-base' : 'text-xs sm:text-sm';

  const iconSize =
    size === 'sm' ? 'h-3 w-3' : size === 'lg' ? 'h-3.5 w-3.5' : 'h-3 w-3';

  return (
    <div
      className={`relative shrink-0 overflow-hidden border shadow-xs flex flex-col items-center justify-center select-none ${dimensions} ${style.surface} ${style.ring} ${style.ink}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg
        viewBox="0 0 48 48"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.18]"
        aria-hidden="true"
      >
        <path
          d="M0 16 H48 M0 32 H48 M16 0 V48 M32 0 V48"
          stroke="currentColor"
          strokeWidth="0.9"
          fill="none"
        />
        <circle cx="40" cy="8" r="11" fill="currentColor" />
      </svg>
      <span className={`relative font-mono-num font-bold tracking-tight leading-none ${codeSize}`}>
        {emblem.code}
      </span>
      <span className="relative mt-0.5 opacity-90">
        {renderMotifIcon(emblem.motif, iconSize)}
      </span>
    </div>
  );
}

interface InitialsAvatarProps {
  name: string;
  size?: 'sm' | 'md' | 'lg';
}

export function InitialsAvatar({ name, size = 'md' }: InitialsAvatarProps) {
  const parts = name
    .replace(/^(Dr\.|Prof\.|Mr\.|Ms\.)\s+/i, '')
    .trim()
    .split(/\s+/);
  const initials = ((parts[0]?.[0] ?? 'N') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '+')).toUpperCase();
  const hash = Array.from(name).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const palettes = [
    'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/70 dark:text-indigo-200 border-indigo-200 dark:border-indigo-800',
    'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800',
    'bg-sky-100 text-sky-800 dark:bg-sky-900/70 dark:text-sky-200 border-sky-200 dark:border-sky-800',
    'bg-amber-100 text-amber-900 dark:bg-amber-900/70 dark:text-amber-200 border-amber-200 dark:border-amber-800',
  ];
  const color = palettes[hash % palettes.length];
  const dim =
    size === 'sm'
      ? 'h-8 w-8 text-xs'
      : size === 'lg'
        ? 'h-12 w-12 text-base'
        : 'h-10 w-10 text-sm';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border font-display font-semibold select-none ${dim} ${color}`}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
