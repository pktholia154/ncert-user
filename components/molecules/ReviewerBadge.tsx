import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { InitialsAvatar } from '@/components/atoms/GeneratedEmblem';
import type { ReviewerInfo } from '@/lib/types/curriculum';

interface ReviewerBadgeProps {
  reviewer: ReviewerInfo;
  moduleLabel?: string;
}

export function ReviewerBadge({ reviewer, moduleLabel }: ReviewerBadgeProps) {
  const formattedDate = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(reviewer.verifiedDate));

  const reviewNoteText =
    moduleLabel && reviewer.reviewNote.startsWith('Verified ')
      ? `${moduleLabel} ${reviewer.reviewNote.charAt(0).toLowerCase()}${reviewer.reviewNote.slice(1)}`
      : reviewer.reviewNote;

  return (
    <aside
      aria-label="Academic Content Verification"
      data-nosnippet="true"
      className="rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-2.5 sm:p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
    >
      <div className="flex items-start gap-2.5">
        <InitialsAvatar name={reviewer.name} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Academically Verified
            </span>
            <span className="text-[11px] text-slate-400 dark:text-slate-600" aria-hidden="true">
              ·
            </span>
            <time dateTime={reviewer.verifiedDate} className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
              Reviewed {formattedDate}
            </time>
          </div>

          <p className="mt-0.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
            Reviewed by {reviewer.name}
            {reviewer.authorName ? (
              <span className="font-normal text-slate-600 dark:text-slate-400">
                {' '}· Authored by {reviewer.authorName}
              </span>
            ) : null}
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-400">
            {reviewer.credentials} · {reviewer.institution}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            {reviewNoteText}
          </p>
        </div>
      </div>
    </aside>
  );
}
