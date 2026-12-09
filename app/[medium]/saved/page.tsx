import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AppShell } from '@/components/organisms/AppShell';
import { SavedChaptersManager } from '@/components/organisms/SavedChaptersManager';
import { Breadcrumbs } from '@/components/molecules/Breadcrumbs';
import {
  buildAppNavContext,
  flattenTaxonomyChapters,
  getTaxonomyByMedium,
  isValidMedium,
} from '@/lib/data/firestore-reader';

export const metadata: Metadata = {
  title: 'Saved Chapters & Study Priorities',
  description:
    'Organize your bookmarked NCERT chapters systematically under parent subjects with study priorities and reading status.',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function SavedPage({
  params,
}: {
  params: Promise<{ medium: string }>;
}) {
  const { medium } = await params;
  if (!isValidMedium(medium)) {
    notFound();
  }

  const taxonomy = await getTaxonomyByMedium(medium);
  const navContext = await buildAppNavContext(taxonomy);
  const catalogChapters = flattenTaxonomyChapters(taxonomy);
  const isHi = medium === 'hi';

  const breadcrumbs = [
    { name: isHi ? 'होम' : 'Home', href: `/${medium}` },
    { name: isHi ? 'सहेजे गए' : 'Saved', href: `/${medium}/saved` },
  ];

  return (
    <AppShell medium={medium} navContext={navContext}>
      <div className="mx-auto max-w-5xl px-3 sm:px-5 pt-2.5 sm:pt-4 pb-6 sm:pb-10">
        <Breadcrumbs items={breadcrumbs} />

        <header className="mb-3">
          <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isHi ? 'सहेजे गए अध्याय' : 'Saved Chapters'}
          </h1>
        </header>

        <SavedChaptersManager medium={medium} catalogChapters={catalogChapters} />
      </div>
    </AppShell>
  );
}
