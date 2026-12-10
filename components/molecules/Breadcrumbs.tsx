'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import {
  DEFAULT_LANG,
  buildClassUrl,
  buildHomeUrl,
  isNonDefaultMedium,
} from '@/lib/i18n/languages';
import type { BreadcrumbItem } from '@/lib/seo/structured-data';

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  /** When true (on `medium: 'nil'` language subjects), adapts Home & Class hub links post-mount to `activeLang`. */
  dynamicLangHub?: boolean;
  classSlug?: string;
}

function isHubHomeHref(href: string): boolean {
  if (href === '/') return true;
  if (href.startsWith('/') && !href.slice(1).includes('/')) {
    return isNonDefaultMedium(href.slice(1));
  }
  return false;
}

export function Breadcrumbs({
  items,
  dynamicLangHub = false,
  classSlug,
}: BreadcrumbsProps) {
  const { activeLang, langHydrated, catalog } = useStudyApp();

  const resolvedItems = useMemo(() => {
    if (!dynamicLangHub || !langHydrated || activeLang === DEFAULT_LANG) {
      return items;
    }

    const classesInLang = catalog?.classesByMedium?.[activeLang];
    const hasClassInLang =
      Boolean(classSlug) &&
      (!classesInLang || classesInLang.includes(classSlug!.toLowerCase()));

    return items.map((item, idx) => {
      if (idx === 0) {
        return {
          ...item,
          name: activeLang === 'hi' ? 'होम' : item.name,
          href: buildHomeUrl(activeLang),
        };
      }
      if (idx === 1 && classSlug) {
        return {
          ...item,
          href: hasClassInLang ? buildClassUrl(classSlug, activeLang) : buildHomeUrl(activeLang),
        };
      }
      return item;
    });
  }, [activeLang, catalog, classSlug, dynamicLangHub, items, langHydrated]);

  return (
    <nav aria-label="Breadcrumb" className="mb-1.5 sm:mb-3">
      <ol className="flex flex-wrap items-center gap-1 text-[11.5px] sm:text-xs text-slate-600 dark:text-slate-400">
        {resolvedItems.map((item, idx) => {
          const isLast = idx === resolvedItems.length - 1;
          return (
            <li key={`${idx}-${item.href}`} className="inline-flex items-center gap-1 min-w-0">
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
                  prefetch={isHubHomeHref(item.href) ? false : undefined}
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
