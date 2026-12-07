import type { Metadata, Viewport } from 'next';
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { StudyAppProvider } from '@/components/providers/StudyAppProvider';
import { getSiteBaseUrl, SITE_NAME } from '@/lib/seo/structured-data';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-body',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0b1120' },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(getSiteBaseUrl()),
  icons: {
    icon: '/favicon.svg',
  },
  title: {
    default: `${SITE_NAME} — NCERT Notes, Solutions & MCQ Quizzes (Classes 6–12)`,
    template: `%s | ${SITE_NAME}`,
  },
  description:
    'SEO-first academic SaaS platform for NCERT Classes 6–12 featuring server-rendered revision notes, KaTeX formulas, interactive plots, NCERT solutions, and tiered MCQ quizzes.',
  openGraph: {
    siteName: SITE_NAME,
    type: 'website',
    title: `${SITE_NAME} — NCERT Notes, Solutions & MCQ Quizzes`,
    description:
      'Explore structured NCERT Classes 6–12 syllabus notes, step-by-step solutions, diagrams, and Foundation/Board/Competitive MCQ quizzes.',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${SITE_NAME} — NCERT Notes, Solutions & MCQ Quizzes`,
    description:
      'Structured NCERT Classes 6–12 study modules with KaTeX math, interactive plots, and tiered practice quizzes.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('ncert_plus_theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`;

const SPECULATION_RULES = JSON.stringify({
  prefetch: [
    {
      source: 'document',
      where: {
        and: [
          { href_matches: '/*' },
          { not: { href_matches: '/api/*' } },
          { not: { href_matches: '/*/progress' } },
          { not: { selector_matches: '[rel~=nofollow]' } },
        ],
      },
      eagerness: 'moderate',
    },
  ],
  prerender: [
    {
      source: 'document',
      where: {
        and: [
          { href_matches: '/en/*' },
          { not: { href_matches: '/api/*' } },
          { not: { href_matches: '/*/progress' } },
          { not: { selector_matches: '[rel~=nofollow]' } },
        ],
      },
      eagerness: 'conservative',
    },
  ],
});

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script
          type="speculationrules"
          dangerouslySetInnerHTML={{ __html: SPECULATION_RULES }}
        />
      </head>
      <body suppressHydrationWarning>
        <StudyAppProvider>{children}</StudyAppProvider>
      </body>
    </html>
  );
}
