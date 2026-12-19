import type { MetadataRoute } from 'next';
import {
  getSiteBaseUrl,
  SITE_BRAND_MARK,
  SITE_NAME,
} from '@/lib/seo/structured-data';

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
    short_name: SITE_BRAND_MARK,
    description:
      'Study official NCERT/CBSE textbooks with structured revision notes, KaTeX formulas, step-by-step solutions, and tiered MCQ quizzes.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#ffffff',
    theme_color: '#ffffff',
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
