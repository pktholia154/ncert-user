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
import { InitialsAvatar } from '@/components/atoms/GeneratedEmblem';
import { PWAInstallButton } from '@/components/molecules/PWAInstallButton';
import { PWAInstallSheet } from '@/components/molecules/PWAInstallSheet';
import { PWAToastAndOffline } from '@/components/molecules/PWAToastAndOffline';
import type { AppNavContext } from '@/lib/data/firestore-reader';
import type { MediumId } from '@/lib/types/curriculum';

interface AppShellProps {
  medium?: MediumId;
  navContext?: AppNavContext;
  children: React.ReactNode;
}

export function AppShell({ medium = 'en', navContext, children }: AppShellProps) {
  const pathname = usePathname() || '/en';
  const router = useRouter();
  const {
    theme,
    toggleTheme,
    user,
    signingIn,
    signInWithGoogle,
    signOutUser,
    bookmarks,
  } = useStudyApp();
  const isHi = medium === 'hi';
  const homeHref = `/${medium}`;
  const exploreHref = `/${medium}/explore`;
  const savedHref = `/${medium}/saved`;
  const profileHref = `/${medium}/profile`;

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
        path.includes('/class-'),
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

  const footerLinks = navContext?.footerLinks ?? [{ href: '/en', label: 'English Medium' }];
  const savedCount = bookmarks.length;

  return (
    <div className="min-h-dvh flex flex-col bg-white text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* Sticky Top Bar (Strict 3-Zone Contract, compact 48px mobile / 52px desktop) */}
      <header
        data-nosnippet="true"
        className="sticky top-0 z-40 h-12 sm:h-13 border-b border-slate-200/90 bg-white/95 backdrop-blur-md dark:border-slate-800/90 dark:bg-[#0B1120]/95"
      >
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-3 sm:gap-8 px-3 sm:px-5">
          {/* Zone 1: Single-element Brand Wordmark */}
          <Link
            href={homeHref}
            prefetch={false}
            onClick={handleHomeClick}
            className="font-display text-[15px] sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            NCERT-ED
          </Link>

          {/* Zone 2: Exactly 4 Primary Pages (Home, Explore, Saved, Profile) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = item.isActive(pathname);
              const isHomeLink = item.key === 'home';
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  prefetch={isHomeLink ? false : undefined}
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

          {/* Zone 3: Compact Smart PWA Install + Theme Toggle + Auth Action */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton medium={medium} />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {user ? (
              <div className="flex items-center gap-1.5">
                <Link
                  href={profileHref}
                  aria-label="Open student profile dashboard"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <InitialsAvatar name={user.displayName || user.email || 'Student'} size="sm" />
                  <span className="hidden sm:inline max-w-[110px] truncate">
                    {user.displayName?.split(' ')[0] || 'Student'}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={signOutUser}
                  aria-label="Sign out"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={signInWithGoogle}
                disabled={signingIn}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400 whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{signingIn ? 'Signing in...' : isHi ? 'साइन इन' : 'Sign in'}</span>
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
              NCERT+ Studio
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
            <Link href="/sitemap.xml" className="hover:text-indigo-700 dark:hover:text-indigo-300">
              XML Sitemap
            </Link>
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
            return (
              <Link
                key={item.key}
                href={item.href}
                prefetch={isHomeLink ? false : undefined}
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

      {/* Adaptive Apple / In-App Browser Visual Bottom Sheet & Feedback Toast */}
      <PWAInstallSheet medium={medium} />
      <PWAToastAndOffline medium={medium} />
    </div>
  );
}

export function BookIconBadge() {
  return <BookOpen className="h-4 w-4" aria-hidden="true" />;
}
