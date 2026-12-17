import type { Metadata } from 'next';
import {
  generateHomeMetadata,
  renderHomeView,
} from '@/components/templates/HomeView';

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  return generateHomeMetadata('en');
}

export default async function HomePage() {
  return renderHomeView('en');
}
