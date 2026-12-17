'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bookmark,
  BookOpen,
  Compass,
  Home,
  LogIn,
  LogOut,
  Moon,
  Sun,
  User,
} from 'lucide-react';
import { useStudyApp } from '@/components/providers/StudyAppProvider';
import { ClientIslandBoundary } from '@/components/atoms/ClientIslandBoundary';
import { InitialsAvatar } from '@/components/atoms/GeneratedEmblem';
import { AuthRequiredModal } from '@/components/molecules/AuthRequiredModal';
import { LanguageSwitcher } from '@/components/molecules/LanguageSwitcher';
import { PWAInstallButton } from '@/components/molecules/PWAInstallButton';
import { PWAInstallSheet } from '@/components/molecules/PWAInstallSheet';
import { PWAToastAndOffline } from '@/components/molecules/PWAToastAndOffline';
import {
  NIL_MEDIUM,
  buildExploreUrl,
  buildHomeUrl,
  buildProfileUrl,
  buildSavedUrl,
  type MediumId,
  type PageLanguageContext,
} from '@/lib/i18n/languages';
import type { AppNavContext } from '@/lib/data/firestore-reader';

interface AppShellProps {
  medium?: MediumId;
  navContext?: AppNavContext;
  pageContext?: PageLanguageContext;
  children: React.ReactNode;
}

export function AppShell({ medium = 'en', navContext, pageContext, children }: AppShellProps) {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const {
    theme,
    toggleTheme,
    activeLang,
    langHydrated,
    user,
    signingIn,
    signInWithGoogle,
    signOutUser,
    bookmarks,
  } = useStudyApp();

  // On shared `medium: 'nil'` language-subject pages, adapt nav links locally post-mount to `activeLang`
  const isNilContent = pageContext?.contentMedium === NIL_MEDIUM;
  const effectiveLang: MediumId = isNilContent && langHydrated ? activeLang : medium;

  const isHi = effectiveLang === 'hi';
  const homeHref = buildHomeUrl(effectiveLang);
  const exploreHref = buildExploreUrl(effectiveLang);
  const savedHref = buildSavedUrl(effectiveLang);
  const profileHref = buildProfileUrl(effectiveLang);

  const handleHomeClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (pathname === homeHref) {
      e.preventDefault();
      router.refresh();
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  };

  const navItems = [
    {
      key: 'home',
      href: homeHref,
      label: isHi ? 'होम' : 'Home',
      icon: Home,
      isActive: (path: string) => path === homeHref,
    },
    {
      key: 'explore',
      href: exploreHref,
      label: isHi ? 'एक्सप्लोर' : 'Explore',
      icon: Compass,
      isActive: (path: string) =>
        path === exploreHref ||
        path.startsWith(`${exploreHref}/`) ||
        /\/class-\d+/.test(path),
    },
    {
      key: 'saved',
      href: savedHref,
      label: isHi ? 'सहेजे गए' : 'Saved',
      icon: Bookmark,
      isActive: (path: string) => path === savedHref || path.startsWith(`${savedHref}/`),
    },
    {
      key: 'profile',
      href: profileHref,
      label: isHi ? 'प्रोफ़ाइल' : 'Profile',
      icon: User,
      isActive: (path: string) =>
        path === profileHref ||
        path.startsWith(`${profileHref}/`) ||
        path.endsWith('/progress'),
    },
  ] as const;

  const footerLinks = navContext?.footerLinks ?? [{ href: '/', label: 'English Medium' }];
  const savedCount = bookmarks.length;

  return (
    <div className="min-h-dvh flex flex-col bg-white text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* Sticky Top Bar (Compact single-row with seamless PWA status-bar safe-area fill) */}
      <header
        data-nosnippet="true"
        className="sticky top-0 z-40 safe-top-header border-b border-slate-200/90 bg-white dark:border-slate-800/90 dark:bg-[#0B1120]"
      >
        <div className="mx-auto flex h-12 sm:h-13 max-w-6xl items-center justify-between gap-1.5 sm:gap-4 px-2.5 sm:px-5">
          {/* Zone 1: Single-element Brand Wordmark */}
          <Link
            href={homeHref}
            prefetch={false}
            onClick={handleHomeClick}
            className="font-display text-[15px] sm:text-base lg:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            NCERT-ED
          </Link>

          {/* Zone 2: Exactly 4 Primary Pages (Home, Explore, Saved, Profile) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = item.isActive(pathname);
              const isHomeLink = item.key === 'home';
              const isPrivateLink = item.key === 'saved' || item.key === 'profile';
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  prefetch={isHomeLink || isPrivateLink ? false : undefined}
                  rel={isPrivateLink ? 'nofollow' : undefined}
                  onClick={isHomeLink ? handleHomeClick : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300 font-semibold'
                      : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.key === 'saved' && savedCount > 0 && (
                    <span className="font-mono-num text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                      ({savedCount})
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Zone 3: Compact Right Actions — Language (icon) · Theme (icon) · Install App (colored) · Sign in (light) */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <ClientIslandBoundary>
              <LanguageSwitcher
                initialMedium={medium}
                initialAvailableMediums={navContext?.availableMediums}
                pageContext={pageContext}
              />
            </ClientIslandBoundary>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="relative inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 after:absolute after:-inset-1 after:content-['']"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <ClientIslandBoundary>
              <PWAInstallButton medium={effectiveLang} />
            </ClientIslandBoundary>

            {user ? (
              <div className="flex items-center gap-1">
                <Link
                  href={profileHref}
                  aria-label="Open student profile dashboard"
                  className="inline-flex h-8 sm:h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100/90 px-1.5 sm:px-2 text-[11px] sm:text-xs font-medium text-slate-800 hover:bg-slate-200/80 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                >
                  <InitialsAvatar name={user.displayName || user.email || 'Student'} size="sm" />
                  <span className="hidden sm:inline max-w-[96px] truncate">
                    {user.displayName?.split(' ')[0] || 'Student'}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={signOutUser}
                  aria-label="Sign out"
                  title="Sign out"
                  className="relative inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white after:absolute after:-inset-1 after:content-['']"
                >
                  <LogOut className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={signingIn}
                className="relative inline-flex h-8 sm:h-9 items-center justify-center gap-1 sm:gap-1.5 rounded-lg border border-slate-200/90 bg-slate-100 px-2 sm:px-2.5 text-[11px] sm:text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-200/80 active:scale-[0.97] disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 after:absolute after:-inset-y-1 after:inset-x-0 after:content-['']"
              >
                <LogIn className="hidden sm:inline h-3.5 w-3.5 shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                <span>{signingIn ? '...' : isHi ? 'साइन इन' : 'Sign in'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="flex-1 pb-20 md:pb-8">
        {children}
      </main>

      {/* Editorial Footer */}
      <footer
        data-nosnippet="true"
        className="hidden md:block border-t border-slate-200 bg-slate-50/70 dark:border-slate-800/80 dark:bg-slate-950/60"
      >
        <div className="mx-auto max-w-6xl px-5 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-400">
          <div>
            <p className="font-display font-semibold text-slate-900 dark:text-slate-100">
              NCERT-ED
            </p>
            <p className="mt-0.5">
              Structured NCERT curriculum notes, textbook solutions, and MCQ drills for Classes 6–12.
            </p>
          </div>
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4">
            <Link href={exploreHref} className="hover:text-indigo-700 dark:hover:text-indigo-300">
              {isHi ? 'सभी अध्याय' : 'Explore Chapters'}
            </Link>
            {footerLinks.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="hover:text-indigo-700 dark:hover:text-indigo-300"
              >
                {item.label}
              </Link>
            ))}
            <a href="/sitemap.xml" className="hover:text-indigo-700 dark:hover:text-indigo-300">
              XML Sitemap
            </a>
          </nav>
        </div>
      </footer>

      {/* Ergonomic Mobile Bottom Navigation Bar (4 primary tabs: Home, Explore, Saved, Profile) */}
      <nav
        aria-label="Mobile bottom navigation"
        data-nosnippet="true"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200/95 bg-white/95 backdrop-blur-md shadow-[0_-2px_12px_rgba(15,23,42,0.06)] dark:border-slate-800/95 dark:bg-[#0B1120]/95 dark:shadow-[0_-2px_12px_rgba(0,0,0,0.3)] safe-bottom-nav"
      >
        <div className="grid grid-cols-4 h-[60px] max-w-lg mx-auto px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.isActive(pathname);
            const isHomeLink = item.key === 'home';
            const isPrivateLink = item.key === 'saved' || item.key === 'profile';
            return (
              <Link
                key={item.key}
                href={item.href}
                prefetch={isHomeLink || isPrivateLink ? false : undefined}
                rel={isPrivateLink ? 'nofollow' : undefined}
                onClick={isHomeLink ? handleHomeClick : undefined}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl transition-colors active:scale-[0.97] ${
                  active
                    ? 'text-indigo-700 dark:text-indigo-300 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 font-medium'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 rounded-full bg-indigo-600 dark:bg-indigo-400"
                  />
                )}
                <span className="relative inline-flex items-center justify-center">
                  <Icon
                    className={`h-5 w-5 transition-transform ${active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`}
                    aria-hidden="true"
                  />
                  {item.key === 'saved' && savedCount > 0 && (
                    <span
                      aria-label={`${savedCount} saved`}
                      className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 inline-flex items-center justify-center rounded-full bg-indigo-600 text-[9px] font-mono-num font-bold text-white dark:bg-indigo-400 dark:text-slate-950 leading-none"
                    >
                      {savedCount > 99 ? '99+' : savedCount}
                    </span>
                  )}
                </span>
                <span className="text-[11px] leading-none tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Adaptive Apple / In-App Browser Visual Bottom Sheet, Auth Gate Modal & Feedback Toast */}
      <ClientIslandBoundary>
        <PWAInstallSheet medium={effectiveLang} />
      </ClientIslandBoundary>
      <ClientIslandBoundary>
        <PWAToastAndOffline medium={effectiveLang} />
      </ClientIslandBoundary>
      <ClientIslandBoundary>
        <AuthRequiredModal medium={effectiveLang} />
      </ClientIslandBoundary>
    </div>
  );
}

export function BookIconBadge() {
  return <BookOpen className="h-4 w-4" aria-hidden="true" />;
}
