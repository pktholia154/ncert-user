import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AppShell } from '@/components/organisms/AppShell';
import { StudyProgressHub } from '@/components/organisms/StudyProgressHub';
import { Breadcrumbs } from '@/components/molecules/Breadcrumbs';
import {
  buildAppNavContext,
  getTaxonomyByMedium,
  isValidMedium,
} from '@/lib/data/firestore-reader';

export const metadata: Metadata = {
  title: 'Study Hub & Saved Progress',
  description: 'Personal chapter progress, saved bookmarks, and MCQ quiz history.',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function StudyProgressPage({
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
  const isHi = medium === 'hi';
  const breadcrumbs = [
    { name: isHi ? 'होम' : 'Home', href: `/${medium}` },
    { name: isHi ? 'अध्ययन हब' : 'Study Hub', href: `/${medium}/progress` },
  ];

  return (
    <AppShell medium={medium} navContext={navContext}>
      <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-7 sm:pt-9 pb-12">
        <Breadcrumbs items={breadcrumbs} />
        <header className="mb-7">
          <h1 className="fluid-h1 font-bold text-slate-900 dark:text-white">
            {isHi ? 'आपका अध्ययन हब' : 'Personal Study Hub'}
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl">
            {isHi
              ? 'पढ़े गए अध्याय, सहेजे गए बुकमार्क और MCQ क्विज़ परिणाम एक स्थान पर देखें।'
              : 'Review your reading progress, saved chapter bookmarks, and MCQ quiz mastery scores.'}
          </p>
        </header>

        <StudyProgressHub medium={medium} />
      </div>
    </AppShell>
  );
}
