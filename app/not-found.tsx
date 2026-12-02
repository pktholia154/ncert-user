import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { AppShell } from '@/components/organisms/AppShell';

export const metadata: Metadata = {
  title: 'Page Not Found (404)',
  description: 'The requested NCERT curriculum route could not be found.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function NotFoundPage() {
  return (
    <AppShell medium="en">
      <div className="mx-auto max-w-2xl px-6 py-20 text-center">
        <p className="font-mono-num text-sm font-semibold text-indigo-700 dark:text-indigo-300">
          HTTP 404
        </p>
        <h1 className="mt-2 fluid-h1 font-bold text-slate-900 dark:text-white">
          Curriculum Page Not Found
        </h1>
        <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-300">
          The class, book, or chapter URL you requested does not exist or has been archived from the current NCERT syllabus.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/en"
            className="inline-flex min-h-[44px] items-center rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400"
          >
            Browse English Medium
          </Link>
          <Link
            href="/hi"
            className="inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            हिन्दी माध्यम देखें
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
