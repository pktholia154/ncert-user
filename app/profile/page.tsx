import type { Metadata } from 'next';
import {
  PROFILE_METADATA,
  renderProfileView,
} from '@/components/templates/CurriculumViews';

export const metadata: Metadata = PROFILE_METADATA;

export default async function ProfilePage() {
  return renderProfileView('en');
}
