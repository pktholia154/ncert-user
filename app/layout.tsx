import type { Metadata, Viewport } from 'next';
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { PWAInstallProvider } from '@/components/providers/PWAInstallProvider';
import { StudyAppProvider } from '@/components/providers/StudyAppProvider';
import { buildOgImageUrl, getSiteBaseUrl, SITE_NAME } from '@/lib/seo/structured-data';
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

const DEFAULT_OG_TITLE = `${SITE_NAME} — NCERT Notes, Solutions & MCQ Quizzes`;
const DEFAULT_OG_DESCRIPTION =
  'Study official NCERT textbooks with structured revision notes, KaTeX formulas, step-by-step NCERT solutions, and tiered MCQ quizzes.';
const DEFAULT_OG_IMAGE = buildOgImageUrl({
  title: DEFAULT_OG_TITLE,
  subtitle: DEFAULT_OG_DESCRIPTION,
  badge: 'NCERT+ Curriculum Library',
});

export const metadata: Metadata = {
  metadataBase: new URL(getSiteBaseUrl()),
  applicationName: SITE_NAME,
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'NCERT-ED',
  },
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  title: {
    default: DEFAULT_OG_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: DEFAULT_OG_DESCRIPTION,
  openGraph: {
    siteName: SITE_NAME,
    type: 'website',
    title: DEFAULT_OG_TITLE,
    description: DEFAULT_OG_DESCRIPTION,
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: DEFAULT_OG_TITLE,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: DEFAULT_OG_TITLE,
    description: DEFAULT_OG_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
  robots: {
    index: true,
    follow: true,
  },
};

const THEME_INIT_SCRIPT = `(function(){try{var raw=localStorage.getItem('ncert_plus_theme');var t=raw?raw.replace(/^"|"$/g,''):'';var isDark=t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches);var root=document.documentElement;root.classList.toggle('dark',isDark);root.style.colorScheme=isDark?'dark':'light';var fRaw=localStorage.getItem('ncert_plus_font_offset');if(fRaw!==null){var fNum=Number(fRaw.replace(/^"|"$/g,''));if(Number.isFinite(fNum)){var clamped=Math.max(-2,Math.min(5,Math.round(fNum)));root.style.setProperty('--reader-font-offset',clamped+'px');}}var c=isDark?'#0b1120':'#ffffff';function syncMeta(){var metas=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<metas.length;i++){metas[i].setAttribute('content',c);}}syncMeta();document.addEventListener('DOMContentLoaded',syncMeta,{once:true});}catch(e){}})();`;

const PWA_PROMPT_CAPTURE_SCRIPT = `(function(){try{var ua=(navigator&&navigator.userAgent)||'';if(/Googlebot|Google-InspectionTool|Storebot-Google|AdsBot-Google|Mediapartners-Google|Bingbot|Applebot|DuckDuckBot|YandexBot|Slurp|Baiduspider|OAI-SearchBot|ChatGPT-User|Claude-SearchBot|PerplexityBot|HeadlessChrome|Lighthouse/i.test(ua)||navigator.webdriver)return;window.__pwaDeferredPrompt=null;window.__pwaAppInstalled=false;window.__pwaInstallerBound=false;window.addEventListener('beforeinstallprompt',function(e){if(window.__pwaInstallerBound)return;e.preventDefault();window.__pwaDeferredPrompt=e;});window.addEventListener('appinstalled',function(){window.__pwaDeferredPrompt=null;window.__pwaAppInstalled=true;});}catch(e){}})();`;

const SPECULATION_RULES = JSON.stringify({
  prefetch: [
    {
      source: 'document',
      where: {
        and: [
          { href_matches: '/*' },
          { not: { href_matches: '/api/*' } },
          { not: { href_matches: '/og*' } },
          { not: { href_matches: '/progress' } },
          { not: { href_matches: '/profile' } },
          { not: { href_matches: '/saved' } },
          { not: { href_matches: '/*/progress' } },
          { not: { href_matches: '/*/profile' } },
          { not: { href_matches: '/*/saved' } },
          { not: { href_matches: '/*?*' } },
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
          { href_matches: '/*/*' },
          { not: { href_matches: '/api/*' } },
          { not: { href_matches: '/og*' } },
          { not: { href_matches: '/progress' } },
          { not: { href_matches: '/profile' } },
          { not: { href_matches: '/saved' } },
          { not: { href_matches: '/*/progress' } },
          { not: { href_matches: '/*/profile' } },
          { not: { href_matches: '/*/saved' } },
          { not: { href_matches: '/*?*' } },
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
        <script dangerouslySetInnerHTML={{ __html: PWA_PROMPT_CAPTURE_SCRIPT }} />
        <script
          type="speculationrules"
          dangerouslySetInnerHTML={{ __html: SPECULATION_RULES }}
        />
      </head>
      <body suppressHydrationWarning>
        <PWAInstallProvider>
          <StudyAppProvider>{children}</StudyAppProvider>
        </PWAInstallProvider>
      </body>
    </html>
  );
}
