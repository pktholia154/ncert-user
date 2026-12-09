'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bookmark,
  BookOpen,
  GraduationCap,
  Home,
  LogIn,
  LogOut,
  Moon,
  Sparkles,
  Sun,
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
  const { theme, toggleTheme, user, signingIn, signInWithGoogle, signOutUser } = useStudyApp();
  const isHi = medium === 'hi';

  const navLinks: Array<{ href: string; label: string; exact?: boolean }> = [
    { href: `/${medium}`, label: isHi ? 'होम' : 'Home', exact: true },
  ];

  if (navContext?.primaryClass) {
    navLinks.push({
      href: `/${medium}/${navContext.primaryClass.slug}`,
      label: navContext.primaryClass.name,
    });
  }

  if (navContext?.primaryBook) {
    navLinks.push({
      href: `/${medium}/${navContext.primaryBook.classSlug}/${navContext.primaryBook.slug}`,
      label: navContext.primaryBook.label,
    });
  }

  navLinks.push({
    href: `/${medium}/progress`,
    label: isHi ? 'अध्ययन हब' : 'Study Hub',
  });

  const activeHref = navLinks
    .filter((item) =>
      item.exact
        ? pathname === item.href
        : pathname === item.href || pathname.startsWith(`${item.href}/`),
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const isActive = (href: string) => activeHref === href;

  const footerLinks = navContext?.footerLinks ?? [{ href: '/en', label: 'English Medium' }];
  const mobileClassHref = navContext?.primaryClass
    ? `/${medium}/${navContext.primaryClass.slug}`
    : `/${medium}`;
  const mobileQuizHref = navContext?.featuredQuizHref ?? `/${medium}`;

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
            href={`/${medium}`}
            className="font-display text-[15px] sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            NCERT+ Studio
          </Link>

          {/* Zone 2: Dynamic Live-Firestore Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-5 text-sm font-medium"
          >
            {navLinks.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
                      : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {item.label}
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
                  href={`/${medium}/progress`}
                  aria-label="Open student study hub"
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
      <main id="main-content" className="flex-1 pb-16 md:pb-8">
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

      {/* Compact Mobile Bottom Navigation (52px height, total sticky <= 12% of mobile viewport) */}
      <nav
        aria-label="Mobile bottom navigation"
        data-nosnippet="true"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B1120]/95 safe-bottom-nav"
      >
        <div className="grid grid-cols-4 h-13 max-w-lg mx-auto">
          <Link
            href={`/${medium}`}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              pathname === `/${medium}`
                ? 'text-indigo-700 dark:text-indigo-300'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>{isHi ? 'होम' : 'Home'}</span>
          </Link>
          <Link
            href={mobileClassHref}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              pathname.includes('/class-') && !pathname.endsWith('/quiz')
                ? 'text-indigo-700 dark:text-indigo-300'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
            <span>{isHi ? 'कक्षाएँ' : 'Classes'}</span>
          </Link>
          <Link
            href={mobileQuizHref}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              pathname.endsWith('/quiz')
                ? 'text-indigo-700 dark:text-indigo-300'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>{isHi ? 'क्विज़' : 'Quizzes'}</span>
          </Link>
          <Link
            href={`/${medium}/progress`}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              pathname.endsWith('/progress')
                ? 'text-indigo-700 dark:text-indigo-300'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Bookmark className="h-4 w-4" aria-hidden="true" />
            <span>{isHi ? 'हब' : 'Saved'}</span>
          </Link>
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
