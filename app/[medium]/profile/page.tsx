import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AppShell } from '@/components/organisms/AppShell';
import { StudentProfileDashboard } from '@/components/organisms/StudentProfileDashboard';
import { Breadcrumbs } from '@/components/molecules/Breadcrumbs';
import {
  buildAppNavContext,
  flattenTaxonomyChapters,
  getTaxonomyByMedium,
  isValidMedium,
} from '@/lib/data/firestore-reader';

export const metadata: Metadata = {
  title: 'Student Profile & Study Dashboard',
  description:
    'Personal student profile, study streaks, daily goals, subject-wise syllabus progress, and MCQ quiz analytics.',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function ProfilePage({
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
  const classOptions = taxonomy.classes.map((cls) => ({
    slug: cls.slug,
    name: cls.name,
  }));
  const isHi = medium === 'hi';

  const breadcrumbs = [
    { name: isHi ? 'होम' : 'Home', href: `/${medium}` },
    { name: isHi ? 'प्रोफ़ाइल' : 'Profile', href: `/${medium}/profile` },
  ];

  return (
    <AppShell medium={medium} navContext={navContext}>
      <div className="mx-auto max-w-6xl px-3 sm:px-5 pt-3 sm:pt-5 pb-6 sm:pb-10">
        <Breadcrumbs items={breadcrumbs} />

        <header className="mb-4">
          <h1 className="fluid-h1 font-bold text-slate-900 dark:text-white">
            {isHi ? 'छात्र प्रोफ़ाइल और अध्ययन डैशबोर्ड' : 'Student Profile & Dashboard'}
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            {isHi
              ? 'अपनी स्ट्रीक, दैनिक लक्ष्य, विषय-वार प्रगति और MCQ क्विज़ प्रदर्शन को एक जगह ट्रैक करें।'
              : 'Track your study streaks, daily learning targets, subject mastery, and quiz analytics.'}
          </p>
        </header>

        <StudentProfileDashboard
          medium={medium}
          catalogChapters={catalogChapters}
          classOptions={classOptions}
        />
      </div>
    </AppShell>
  );
}
