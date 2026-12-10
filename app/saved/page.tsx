import type { Metadata } from 'next';
import {
  renderSavedView,
  SAVED_METADATA,
} from '@/components/templates/CurriculumViews';

export const metadata: Metadata = SAVED_METADATA;

export default async function SavedPage() {
  return renderSavedView('en');
}
