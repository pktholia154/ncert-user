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
  { lightBg: string; darkBg: string; ring: string; ink: string; accent: string }
> = {
  indigo: {
    lightBg: 'bg-indigo-50',
    darkBg: 'dark:bg-indigo-950/60',
    ring: 'border-indigo-200/80 dark:border-indigo-800/70',
    ink: 'text-indigo-700 dark:text-indigo-300',
    accent: '#4338CA',
  },
  emerald: {
    lightBg: 'bg-emerald-50',
    darkBg: 'dark:bg-emerald-950/60',
    ring: 'border-emerald-200/80 dark:border-emerald-800/70',
    ink: 'text-emerald-700 dark:text-emerald-300',
    accent: '#059669',
  },
  amber: {
    lightBg: 'bg-amber-50',
    darkBg: 'dark:bg-amber-950/60',
    ring: 'border-amber-200/80 dark:border-amber-800/70',
    ink: 'text-amber-800 dark:text-amber-300',
    accent: '#D97706',
  },
  sky: {
    lightBg: 'bg-sky-50',
    darkBg: 'dark:bg-sky-950/60',
    ring: 'border-sky-200/80 dark:border-sky-800/70',
    ink: 'text-sky-700 dark:text-sky-300',
    accent: '#0284C7',
  },
  rose: {
    lightBg: 'bg-rose-50',
    darkBg: 'dark:bg-rose-950/60',
    ring: 'border-rose-200/80 dark:border-rose-800/70',
    ink: 'text-rose-700 dark:text-rose-300',
    accent: '#E11D48',
  },
  violet: {
    lightBg: 'bg-violet-50',
    darkBg: 'dark:bg-violet-950/60',
    ring: 'border-violet-200/80 dark:border-violet-800/70',
    ink: 'text-violet-700 dark:text-violet-300',
    accent: '#7C3AED',
  },
  teal: {
    lightBg: 'bg-teal-50',
    darkBg: 'dark:bg-teal-950/60',
    ring: 'border-teal-200/80 dark:border-teal-800/70',
    ink: 'text-teal-700 dark:text-teal-300',
    accent: '#0D9488',
  },
  slate: {
    lightBg: 'bg-slate-100',
    darkBg: 'dark:bg-slate-800',
    ring: 'border-slate-200 dark:border-slate-700',
    ink: 'text-slate-700 dark:text-slate-200',
    accent: '#475569',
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
      ? 'h-10 w-10 rounded-lg'
      : size === 'lg'
        ? 'h-14 w-14 rounded-xl'
        : 'h-12 w-12 rounded-xl';

  const codeSize =
    size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-base' : 'text-sm';

  const iconSize =
    size === 'sm' ? 'h-3.5 w-3.5' : size === 'lg' ? 'h-4 w-4' : 'h-3.5 w-3.5';

  return (
    <div
      className={`relative shrink-0 overflow-hidden border flex flex-col items-center justify-center select-none ${dimensions} ${style.lightBg} ${style.darkBg} ${style.ring} ${style.ink}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg
        viewBox="0 0 48 48"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.12] dark:opacity-[0.2]"
        aria-hidden="true"
      >
        <path
          d="M0 16 H48 M0 32 H48 M16 0 V48 M32 0 V48"
          stroke={style.accent}
          strokeWidth="0.75"
          fill="none"
        />
        <circle cx="40" cy="8" r="10" fill={style.accent} />
      </svg>
      <span className={`relative font-mono-num font-bold tracking-tight leading-none ${codeSize}`}>
        {emblem.code}
      </span>
      <span className="relative mt-0.5 opacity-80">
        {renderMotifIcon(emblem.motif, iconSize)}
      </span>
    </div>
  );
}

interface InitialsAvatarProps {
  name: string;
  size?: 'sm' | 'md';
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
  const dim = size === 'sm' ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-sm';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border font-display font-semibold select-none ${dim} ${color}`}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
