import { notFound, permanentRedirect } from 'next/navigation';
import { isValidMedium } from '@/lib/data/firestore-reader';

export default async function LegacyStudyProgressRedirect({
  params,
}: {
  params: Promise<{ medium: string }>;
}) {
  const { medium } = await params;
  if (!isValidMedium(medium)) {
    notFound();
  }
  permanentRedirect(`/${medium}/profile`);
}
