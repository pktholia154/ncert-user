import type { MetadataRoute } from 'next';
import { getSiteBaseUrl, SITE_NAME } from '@/lib/seo/structured-data';

type ExtendedManifest = MetadataRoute.Manifest & {
  launch_handler?: {
    client_mode: string | string[];
  };
};

export default function manifest(): ExtendedManifest {
  const baseUrl = getSiteBaseUrl();

  return {
    id: '/',
    name: SITE_NAME,
    short_name: 'NCERT+',
    description:
      'Study official NCERT textbooks with structured revision notes, KaTeX formulas, step-by-step solutions, and tiered MCQ quizzes.',
    start_url: '/en?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#ffffff',
    theme_color: '#0f172a',
    categories: ['education', 'books'],
    launch_handler: {
      client_mode: ['focus-existing', 'auto'],
    },
    prefer_related_applications: false,
    related_applications: [
      {
        platform: 'webapp',
        url: `${baseUrl}/manifest.webmanifest`,
      },
    ],
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
