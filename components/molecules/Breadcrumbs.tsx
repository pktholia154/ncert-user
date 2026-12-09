import React from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { BreadcrumbItem } from '@/lib/seo/structured-data';

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
}

export function Breadcrumbs({ items }: BreadcrumbsProps) {
  return (
    <nav aria-label="Breadcrumb" className="mb-2.5 sm:mb-3.5">
      <ol className="flex flex-wrap items-center gap-1 text-[11px] sm:text-xs text-slate-600 dark:text-slate-400">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={item.href} className="inline-flex items-center gap-1 min-w-0">
              {idx > 0 && (
                <ChevronRight
                  className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-600"
                  aria-hidden="true"
                />
              )}
              {isLast ? (
                <span
                  aria-current="page"
                  className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[220px] sm:max-w-none"
                >
                  {item.name}
                </span>
              ) : (
                <Link
                  href={item.href}
                  prefetch={item.href === '/en' || item.href === '/hi' ? false : undefined}
                  className="hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors whitespace-nowrap"
                >
                  {item.name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
