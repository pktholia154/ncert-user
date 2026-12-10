import type { Metadata } from 'next';
import {
  generateExploreMetadata,
  renderExploreView,
} from '@/components/templates/CurriculumViews';

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  return generateExploreMetadata('en');
}

export default async function ExplorePage() {
  return renderExploreView('en');
}
