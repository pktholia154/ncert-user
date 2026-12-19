import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import {
  DEFAULT_LANG,
  buildChapterUrl,
  buildProfileUrl,
  isNonDefaultMedium,
  type MediumId,
} from '@/lib/i18n/languages';
import {
  lookupLiveRouteRegistryDoc,
  normalizeModuleSlug,
} from '@/lib/data/firestore-reader';
import {
  generateBookMetadata,
  generateClassMetadata,
  generateExploreMetadata,
  generateHomeMetadata,
  generateModuleMetadata,
  PROFILE_METADATA,
  renderBookView,
  renderClassView,
  renderExploreView,
  renderHomeView,
  renderModuleView,
  renderProfileView,
  renderSavedView,
  SAVED_METADATA,
} from '@/components/templates/CurriculumViews';

import { collectStaticSlugParams } from '@/lib/seo/prewarm';

export const revalidate = 3600;
export const dynamicParams = true;

/**
 * Pre-renders all published class, textbook, and chapter module pages at build time
 * so search crawlers and users receive ready HTML immediately on the very first hit.
 */
export async function generateStaticParams(): Promise<Array<{ slug: string[] }>> {
  try {
    return await collectStaticSlugParams(500);
  } catch {
    return [];
  }
}

interface ParsedRoute {
  medium: MediumId;
  rest: string[];
  isLegacyEnPrefix: boolean;
}

function parseSlugSegments(rawSlug: string[]): ParsedRoute {
  const slug = rawSlug.map((s) => decodeURIComponent(s).toLowerCase());
  if (slug[0] === DEFAULT_LANG) {
    return {
      medium: DEFAULT_LANG,
      rest: slug.slice(1),
      isLegacyEnPrefix: true,
    };
  }
  if (slug.length > 0 && isNonDefaultMedium(slug[0])) {
    return {
      medium: slug[0],
      rest: slug.slice(1),
      isLegacyEnPrefix: false,
    };
  }
  return {
    medium: DEFAULT_LANG,
    rest: slug,
    isLegacyEnPrefix: false,
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { medium, rest, isLegacyEnPrefix } = parseSlugSegments(slug);

  if (isLegacyEnPrefix) {
    return { title: 'Redirecting', robots: { index: false, follow: false } };
  }

  if (rest.length === 0) {
    return generateHomeMetadata(medium);
  }

  if (rest.length === 1) {
    const first = rest[0];
    if (medium !== DEFAULT_LANG) {
      if (first === 'explore') return generateExploreMetadata(medium);
      if (first === 'saved') return SAVED_METADATA;
      if (first === 'profile' || first === 'progress') return PROFILE_METADATA;
    }
    return generateClassMetadata(medium, first);
  }

  if (rest.length === 2) {
    return generateBookMetadata(medium, rest[0], rest[1]);
  }

  if (rest.length === 4) {
    return generateModuleMetadata(medium, rest[0], rest[1], rest[2], rest[3]);
  }

  return { title: 'Page Not Found', robots: { index: false, follow: false } };
}

export default async function CurriculumCatchAllPage({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  const { medium, rest, isLegacyEnPrefix } = parseSlugSegments(slug);

  // Defense-in-depth redirect if `/en` or `/en/*` bypasses edge middleware
  if (isLegacyEnPrefix) {
    const target = rest.length === 0 ? '/' : `/${rest.join('/')}`;
    permanentRedirect(target);
  }

  // 1. Regional medium home hub (`/hi`, `/ta`, ...)
  if (rest.length === 0) {
    return renderHomeView(medium);
  }

  // 2. Single-segment path: regional utility hub (`/hi/explore`, `/hi/saved`, `/hi/profile`) OR Class hub (`/class-10`, `/hi/class-10`)
  if (rest.length === 1) {
    const segment = rest[0];
    if (medium !== DEFAULT_LANG) {
      if (segment === 'explore') return renderExploreView(medium);
      if (segment === 'saved') return renderSavedView(medium);
      if (segment === 'profile') return renderProfileView(medium);
      if (segment === 'progress') permanentRedirect(buildProfileUrl(medium));
    }
    return renderClassView(medium, segment);
  }

  // 3. Textbook / Subject hub (`/class-10/math`, `/class-10/hindi`, `/hi/class-10/math`)
  if (rest.length === 2) {
    return renderBookView(medium, rest[0], rest[1]);
  }

  // 4. Legacy 3-segment chapter root (`/class-10/math/chapter-1` -> `.../overview`)
  if (rest.length === 3) {
    const [classSlug, subjectSlug, chapterSlug] = rest;
    if (!/^class-\d+$/.test(classSlug)) {
      notFound();
    }
    permanentRedirect(buildChapterUrl(classSlug, subjectSlug, chapterSlug, 'overview', medium));
  }

  // 5. Chapter module page (`/class-10/math/chapter-1/overview`, `/hi/class-10/math/chapter-1/notes`)
  if (rest.length === 4) {
    const [classSlug, subjectSlug, chapterSlug, rawModule] = rest;
    if (!normalizeModuleSlug(rawModule)) {
      const regEntry = await lookupLiveRouteRegistryDoc(`/${slug.join('/').toLowerCase()}`);
      if (regEntry?.statusCode === 301 && regEntry.toPath) {
        permanentRedirect(regEntry.toPath);
      }
      notFound();
    }
    return renderModuleView(medium, classSlug, subjectSlug, chapterSlug, rawModule);
  }

  // 6. Anything deeper -> check route_registry or return genuine 404
  const regEntry = await lookupLiveRouteRegistryDoc(`/${slug.join('/').toLowerCase()}`);
  if (regEntry?.statusCode === 301 && regEntry.toPath) {
    permanentRedirect(regEntry.toPath);
  }
  notFound();
}
