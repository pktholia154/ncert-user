import { permanentRedirect } from 'next/navigation';

export default function LegacyProgressRedirect() {
  permanentRedirect('/profile');
}
