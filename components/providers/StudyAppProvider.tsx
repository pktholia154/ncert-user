'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { User } from 'firebase/auth';
import { isValidDateKey, sanitizeFirestoreId } from '@/lib/firebase/validation';
import {
  DEFAULT_LANG,
  LANG_STORAGE_KEY,
  SUPPORTED_MEDIUMS,
  isContentMedium,
  normalizePreferredLang,
} from '@/lib/i18n/languages';
import { clearLegacyQuizStorage } from '@/lib/quiz/storage';
import { computeNextActivityAnalytics, toLocalDateKey } from '@/lib/study/analytics';
import type {
  BookmarkPriority,
  BookmarkRecord,
  CatalogManifestResponse,
  ChapterReadingStatus,
  ContentMedium,
  MediumId,
  ModuleSlug,
  QuizAttemptRecord,
  QuizTierId,
  StudyGoalSettings,
  StudyProgressRecord,
  UserAnalyticsSummary,
} from '@/lib/types/curriculum';

const STORAGE_KEYS = {
  theme: 'ncert_plus_theme',
  fontOffset: 'ncert_plus_font_offset',
  authSession: 'ncert_plus_auth_session_v1',
  catalogCache: 'ncert_catalog_manifest_v1',
};

const LEGACY_ANONYMOUS_USER_KEYS = [
  'ncert_plus_progress_v1',
  'ncert_plus_bookmarks_v1',
  'ncert_plus_attempts_v1',
  'ncert_plus_bookmark_priorities_v1',
  'ncert_plus_bookmark_notes_v1',
  'ncert_plus_study_goal_v1',
  'ncert_plus_activity_dates_v1',
];

const MIN_FONT_OFFSET = -2;
const MAX_FONT_OFFSET = 5;

function clampFontOffset(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(MIN_FONT_OFFSET, Math.min(MAX_FONT_OFFSET, Math.round(value)));
}

function syncDocumentFontOffset(offset: number): void {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty('--reader-font-offset', `${clampFontOffset(offset)}px`);
}

const CATALOG_CACHE_TTL_MS = 60 * 1000;

function isAutomatedCrawler(): boolean {
  if (typeof navigator === 'undefined') return false;
  if (navigator.webdriver === true) return true;
  const ua = navigator.userAgent || '';
  return /Googlebot|Google-InspectionTool|Storebot-Google|AdsBot-Google|Mediapartners-Google|Bingbot|Applebot|DuckDuckBot|YandexBot|Slurp|Baiduspider|OAI-SearchBot|ChatGPT-User|Claude-SearchBot|PerplexityBot|HeadlessChrome|Lighthouse/i.test(
    ua,
  );
}

interface CachedCatalogEnvelope {
  fetchedAt: number;
  data: CatalogManifestResponse;
}

const DEFAULT_STUDY_GOAL: StudyGoalSettings = {
  dailyTarget: 2,
  focusClassSlug: 'all',
};

const DEFAULT_USER_ANALYTICS: UserAnalyticsSummary = {
  currentStreak: 0,
  longestStreak: 0,
  totalStudyActions: 0,
  todayDate: '',
  todayActionsCount: 0,
  lastActiveDate: '',
  recentActivityDates: [],
};

type ThemeMode = 'light' | 'dark';

const THEME_SURFACE_COLOR: Record<ThemeMode, string> = {
  light: '#ffffff',
  dark: '#0b1120',
};

function syncDocumentTheme(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', mode === 'dark');
  root.style.colorScheme = mode;

  const color = THEME_SURFACE_COLOR[mode];
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  metas.forEach((meta) => {
    meta.setAttribute('content', color);
  });
}

type FirebaseRuntimeModules = {
  authMod: typeof import('firebase/auth');
  fsMod: typeof import('firebase/firestore');
  clientMod: typeof import('@/lib/firebase/client');
};

export interface BookmarkInputItem {
  chapterKey: string;
  title: string;
  href: string;
  subjectName: string;
  className: string;
}

export interface QuizAttemptInput {
  chapterKey: string;
  chapterTitle: string;
  quizId?: string;
  quizTitle?: string;
  tier: QuizTierId;
  score: number;
  total: number;
  wrongCount?: number;
  skippedCount?: number;
  durationSeconds?: number;
  accuracyPercent: number;
}

export type PendingAuthAction =
  | { type: 'bookmark'; item: BookmarkInputItem }
  | { type: 'toggle-complete'; entry: Omit<StudyProgressRecord, 'updatedAtIso'> }
  | { type: 'save-quiz'; attempt: QuizAttemptInput }
  | { type: 'generic' };

export interface AuthPromptState {
  open: boolean;
  actionKind: 'bookmark' | 'progress' | 'quiz' | 'goal';
  itemTitle?: string;
}

interface StudyContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  fontOffset: number;
  minFontOffset: number;
  maxFontOffset: number;
  increaseFont: () => void;
  decreaseFont: () => void;
  resetFont: () => void;
  activeLang: MediumId;
  langHydrated: boolean;
  setActiveLang: (lang: MediumId) => void;
  catalog: CatalogManifestResponse | null;
  availableMediums: MediumId[];
  user: User | null;
  authReady: boolean;
  userDataLoaded: boolean;
  signingIn: boolean;
  authError: string | null;
  authPrompt: AuthPromptState;
  actionToast: string | null;
  openAuthPrompt: (
    actionKind: AuthPromptState['actionKind'],
    itemTitle?: string,
    pendingAction?: PendingAuthAction,
  ) => void;
  closeAuthPrompt: () => void;
  dismissActionToast: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  progressList: StudyProgressRecord[];
  latestReading: StudyProgressRecord | null;
  bookmarks: BookmarkRecord[];
  bookmarkPriorities: Record<string, BookmarkPriority>;
  bookmarkNotes: Record<string, string>;
  studyGoal: StudyGoalSettings;
  activityDates: string[];
  userAnalytics: UserAnalyticsSummary;
  quizAttempts: QuizAttemptRecord[];
  getChapterReadingStatus: (chapterKey: string) => ChapterReadingStatus;
  recordChapterVisit: (entry: Omit<StudyProgressRecord, 'updatedAtIso'>) => Promise<void>;
  toggleChapterComplete: (entry: Omit<StudyProgressRecord, 'updatedAtIso'>) => Promise<boolean>;
  toggleBookmark: (item: BookmarkInputItem) => Promise<boolean>;
  isBookmarked: (chapterKey: string) => boolean;
  setBookmarkPriority: (chapterKey: string, priority: BookmarkPriority) => Promise<void>;
  setBookmarkNote: (chapterKey: string, note: string) => Promise<void>;
  updateStudyGoal: (patch: Partial<StudyGoalSettings>) => Promise<void>;
  recordQuizAttempt: (attempt: QuizAttemptInput) => Promise<boolean>;
  promptSignInForQuizSave: (attempt: QuizAttemptInput) => void;
}

const StudyContext = createContext<StudyContextValue | null>(null);

function normalizeStoredHref(raw: unknown): string {
  if (typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed) return '/';
  if (trimmed === '/en' || trimmed === '/en/') return '/';
  if (trimmed.startsWith('/en/')) return trimmed.slice(3) || '/';
  return trimmed;
}

function titleCaseSlug(raw: string): string {
  return raw
    .split('-')
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');
}

function safeReadLocal<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T | null;
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
    if (
      typeof fallback === 'object' &&
      fallback !== null &&
      !Array.isArray(fallback) &&
      (typeof parsed !== 'object' || Array.isArray(parsed))
    ) {
      return fallback;
    }
    return parsed;
  } catch {
    return fallback;
  }
}

function safeWriteLocal<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors in private browsing modes
  }
}

function safeRemoveLocal(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
}

function sanitizeFocusClassSlug(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_STUDY_GOAL.focusClassSlug;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned || cleaned.length > 64 || !/^[a-z0-9-]+$/.test(cleaned)) {
    return DEFAULT_STUDY_GOAL.focusClassSlug;
  }
  return cleaned;
}

function sanitizePriority(raw: unknown): BookmarkPriority {
  if (raw === 'high' || raw === 'normal' || raw === 'low') return raw;
  return 'normal';
}

export function StudyAppProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [fontOffset, setFontOffset] = useState<number>(0);
  const [activeLang, setActiveLangState] = useState<MediumId>(DEFAULT_LANG);
  const [langHydrated, setLangHydrated] = useState(false);
  const [catalog, setCatalog] = useState<CatalogManifestResponse | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userDataLoaded, setUserDataLoaded] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authPrompt, setAuthPrompt] = useState<AuthPromptState>({
    open: false,
    actionKind: 'bookmark',
  });
  const [actionToast, setActionToast] = useState<string | null>(null);

  const [progressList, setProgressList] = useState<StudyProgressRecord[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [bookmarkPriorities, setBookmarkPriorities] = useState<Record<string, BookmarkPriority>>({});
  const [bookmarkNotes, setBookmarkNotes] = useState<Record<string, string>>({});
  const [studyGoal, setStudyGoal] = useState<StudyGoalSettings>(DEFAULT_STUDY_GOAL);
  const [activityDates, setActivityDates] = useState<string[]>([]);
  const [userAnalytics, setUserAnalytics] = useState<UserAnalyticsSummary>(DEFAULT_USER_ANALYTICS);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttemptRecord[]>([]);

  const firebasePromiseRef = useRef<Promise<FirebaseRuntimeModules> | null>(null);
  const authListenerAttachedRef = useRef(false);
  const userProfileReadyRef = useRef<{ uid: string; promise: Promise<boolean> } | null>(null);
  const progressWriteQueueRef = useRef<Map<string, Promise<void>>>(new Map());
  const activityWriteQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingActionRef = useRef<PendingAuthAction | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeLangRef = useRef<MediumId>(DEFAULT_LANG);
  const userAnalyticsRef = useRef<UserAnalyticsSummary>(DEFAULT_USER_ANALYTICS);
  const progressListRef = useRef<StudyProgressRecord[]>([]);
  const bookmarksRef = useRef<BookmarkRecord[]>([]);
  const unsubRef = useRef<{
    auth: (() => void) | null;
    profile: (() => void) | null;
    progress: (() => void) | null;
    bookmarks: (() => void) | null;
    attempts: (() => void) | null;
  }>({
    auth: null,
    profile: null,
    progress: null,
    bookmarks: null,
    attempts: null,
  });

  useEffect(() => {
    activeLangRef.current = activeLang;
  }, [activeLang]);

  useEffect(() => {
    userAnalyticsRef.current = userAnalytics;
  }, [userAnalytics]);

  useEffect(() => {
    progressListRef.current = progressList;
  }, [progressList]);

  useEffect(() => {
    bookmarksRef.current = bookmarks;
  }, [bookmarks]);

  const showToast = useCallback((message: string) => {
    setActionToast(message);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setActionToast(null);
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  const dismissActionToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setActionToast(null);
  }, []);

  const resetUserScopedState = useCallback(() => {
    userProfileReadyRef.current = null;
    setProgressList([]);
    setBookmarks([]);
    setBookmarkPriorities({});
    setBookmarkNotes({});
    setStudyGoal(DEFAULT_STUDY_GOAL);
    setActivityDates([]);
    setUserAnalytics(DEFAULT_USER_ANALYTICS);
    setQuizAttempts([]);
    setUserDataLoaded(false);
  }, []);

  const openAuthPrompt = useCallback(
    (
      actionKind: AuthPromptState['actionKind'],
      itemTitle?: string,
      pendingAction?: PendingAuthAction,
    ) => {
      pendingActionRef.current = pendingAction ?? null;
      setAuthError(null);
      setAuthPrompt({
        open: true,
        actionKind,
        itemTitle,
      });
    },
    [],
  );

  const closeAuthPrompt = useCallback(() => {
    pendingActionRef.current = null;
    setAuthError(null);
    setAuthPrompt((prev) => ({ ...prev, open: false }));
  }, []);

  const loadFirebaseModules = useCallback((): Promise<FirebaseRuntimeModules> => {
    if (!firebasePromiseRef.current) {
      firebasePromiseRef.current = Promise.all([
        import('firebase/auth'),
        import('firebase/firestore'),
        import('@/lib/firebase/client'),
      ]).then(([authMod, fsMod, clientMod]) => ({ authMod, fsMod, clientMod }));
    }
    return firebasePromiseRef.current;
  }, []);

  /**
   * Ensures the parent `users/{uid}` document exists (Master Gate prerequisite in firestore.rules)
   * using a per-uid memoized promise so concurrent subcollection writes never race ahead of it.
   */
  const ensureUserProfileDoc = useCallback(
    (targetUser: User): Promise<boolean> => {
      if (userProfileReadyRef.current?.uid === targetUser.uid) {
        return userProfileReadyRef.current.promise;
      }

      const promise = (async () => {
        try {
          const { fsMod, clientMod } = await loadFirebaseModules();
          const db = clientMod.getFirestoreDb();
          const userDocRef = fsMod.doc(db, 'users', targetUser.uid);
          const snap = await fsMod.getDoc(userDocRef);
          if (!snap.exists()) {
            const safeDisplayName =
              (targetUser.displayName || targetUser.email?.split('@')[0] || 'Student')
                .trim()
                .slice(0, 120) || 'Student';
            const profilePayload: Record<string, unknown> = {
              uid: targetUser.uid,
              displayName: safeDisplayName,
              preferredMedium: normalizePreferredLang(activeLangRef.current),
              dailyTarget: DEFAULT_STUDY_GOAL.dailyTarget,
              focusClassSlug: DEFAULT_STUDY_GOAL.focusClassSlug,
              currentStreak: 0,
              longestStreak: 0,
              totalStudyActions: 0,
              todayActionsCount: 0,
              recentActivityDates: [],
              createdAt: fsMod.serverTimestamp(),
              updatedAt: fsMod.serverTimestamp(),
            };
            if (targetUser.email && targetUser.email.trim()) {
              profilePayload.email = targetUser.email.trim().slice(0, 180);
            }
            try {
              await fsMod.setDoc(userDocRef, profilePayload);
            } catch (createErr) {
              const verifySnap = await fsMod.getDoc(userDocRef);
              if (!verifySnap.exists()) {
                throw createErr;
              }
            }
          }
          return true;
        } catch (err) {
          userProfileReadyRef.current = null;
          try {
            const { clientMod } = await loadFirebaseModules();
            clientMod.handleFirestoreError(
              err,
              clientMod.OperationType.WRITE,
              `users/${targetUser.uid}`,
            );
          } catch {
            // Structured error already logged by handleFirestoreError
          }
          return false;
        }
      })();

      userProfileReadyRef.current = { uid: targetUser.uid, promise };
      return promise;
    },
    [loadFirebaseModules],
  );

  /**
   * Serialized cloud sync for streak, rolling 90-day activity dates, and today's study actions
   * stored directly on `users/{uid}` so streak & daily goal progress stay identical across devices.
   */
  const syncStudyActivityForUser = useCallback(
    async (targetUser: User): Promise<void> => {
      const task = activityWriteQueueRef.current
        .catch(() => undefined)
        .then(async () => {
          const profileReady = await ensureUserProfileDoc(targetUser);
          if (!profileReady) return;

          const path = `users/${targetUser.uid}`;
          try {
            const { fsMod, clientMod } = await loadFirebaseModules();
            const db = clientMod.getFirestoreDb();
            const userRef = fsMod.doc(db, 'users', targetUser.uid);

            const nextAnalytics = computeNextActivityAnalytics(userAnalyticsRef.current, new Date());
            userAnalyticsRef.current = nextAnalytics;
            setUserAnalytics(nextAnalytics);
            setActivityDates(nextAnalytics.recentActivityDates);

            await fsMod.updateDoc(userRef, {
              currentStreak: nextAnalytics.currentStreak,
              longestStreak: nextAnalytics.longestStreak,
              totalStudyActions: nextAnalytics.totalStudyActions,
              todayDate: nextAnalytics.todayDate,
              todayActionsCount: nextAnalytics.todayActionsCount,
              lastActiveDate: nextAnalytics.lastActiveDate,
              recentActivityDates: nextAnalytics.recentActivityDates,
              updatedAt: fsMod.serverTimestamp(),
            });
          } catch (err) {
            try {
              const { clientMod } = await loadFirebaseModules();
              clientMod.handleFirestoreError(err, clientMod.OperationType.UPDATE, path);
            } catch {
              // Structured error logged
            }
          }
        });

      activityWriteQueueRef.current = task;
      await task;
    },
    [ensureUserProfileDoc, loadFirebaseModules],
  );

  const upsertProgressForUser = useCallback(
    async (
      targetUser: User,
      entry: Omit<StudyProgressRecord, 'updatedAtIso'>,
      options: { explicitToggle?: boolean } = {},
    ): Promise<void> => {
      const safeKey = sanitizeFirestoreId(entry.chapterKey);
      const docPath = `users/${targetUser.uid}/progress/${safeKey}`;
      const queueKey = `${targetUser.uid}:${safeKey}`;

      const prevTask = progressWriteQueueRef.current.get(queueKey) ?? Promise.resolve();
      const currentTask = prevTask
        .catch(() => undefined)
        .then(async () => {
          const profileReady = await ensureUserProfileDoc(targetUser);
          if (!profileReady) return;

          try {
            const { fsMod, clientMod } = await loadFirebaseModules();
            const db = clientMod.getFirestoreDb();
            const ref = fsMod.doc(db, 'users', targetUser.uid, 'progress', safeKey);
            const safeTitle =
              (entry.chapterTitle || 'NCERT Chapter').trim().slice(0, 180) || 'NCERT Chapter';
            const safeSubjectName = (entry.subjectName || titleCaseSlug(entry.subjectSlug || ''))
              .trim()
              .slice(0, 80);
            const safeClassName = (entry.className || titleCaseSlug(entry.classSlug || ''))
              .trim()
              .slice(0, 64);

            const existingSnap = await fsMod.getDoc(ref);
            const existingData = existingSnap.exists() ? existingSnap.data() : null;

            const existingPercent =
              typeof existingData?.percentComplete === 'number'
                ? Math.max(0, Math.min(100, Math.round(existingData.percentComplete)))
                : 0;
            const existingCompleted = Boolean(existingData?.completed);
            const existingModule =
              typeof existingData?.lastModule === 'string' ? existingData.lastModule : '';
            const existingUpdatedIso =
              existingData?.updatedAt && typeof existingData.updatedAt.toDate === 'function'
                ? existingData.updatedAt.toDate().toISOString()
                : '';

            const requestedPercent = Math.min(100, Math.max(0, Math.round(entry.percentComplete)));
            const safeCompleted = options.explicitToggle
              ? Boolean(entry.completed)
              : existingCompleted || Boolean(entry.completed);
            const safePercent = options.explicitToggle
              ? requestedPercent
              : safeCompleted
                ? 100
                : Math.max(existingPercent, requestedPercent);

            // Quota-friendly no-op guard for automatic chapter revisits on the same day
            const todayKey = toLocalDateKey(new Date());
            const updatedSameDay =
              existingUpdatedIso && toLocalDateKey(existingUpdatedIso) === todayKey;
            if (
              !options.explicitToggle &&
              existingSnap.exists() &&
              existingModule === entry.lastModule &&
              existingPercent === safePercent &&
              existingCompleted === safeCompleted &&
              updatedSameDay
            ) {
              return;
            }

            const nowIso = new Date().toISOString();
            const optimisticRecord: StudyProgressRecord = {
              ...entry,
              chapterKey: safeKey,
              chapterTitle: safeTitle,
              subjectName: safeSubjectName,
              className: safeClassName,
              percentComplete: safePercent,
              completed: safeCompleted,
              updatedAtIso: nowIso,
            };
            setProgressList((prev) => {
              const filtered = prev.filter((p) => p.chapterKey !== safeKey);
              return [optimisticRecord, ...filtered].slice(0, 100);
            });

            const updatePayload: Record<string, unknown> = {
              lastModule: entry.lastModule,
              percentComplete: safePercent,
              completed: safeCompleted,
              chapterTitle: safeTitle,
              updatedAt: fsMod.serverTimestamp(),
            };
            if (safeSubjectName) updatePayload.subjectName = safeSubjectName;
            if (safeClassName) updatePayload.className = safeClassName;

            if (existingSnap.exists()) {
              await fsMod.updateDoc(ref, updatePayload);
            } else {
              const createPayload: Record<string, unknown> = {
                userId: targetUser.uid,
                chapterKey: safeKey,
                medium: isContentMedium(entry.medium) ? entry.medium : DEFAULT_LANG,
                classSlug: (entry.classSlug || 'class').trim().slice(0, 64) || 'class',
                subjectSlug: (entry.subjectSlug || 'subject').trim().slice(0, 64) || 'subject',
                chapterSlug: (entry.chapterSlug || safeKey).trim().slice(0, 128) || safeKey,
                chapterTitle: safeTitle,
                lastModule: entry.lastModule,
                percentComplete: safePercent,
                completed: safeCompleted,
                createdAt: fsMod.serverTimestamp(),
                updatedAt: fsMod.serverTimestamp(),
              };
              if (safeSubjectName) createPayload.subjectName = safeSubjectName;
              if (safeClassName) createPayload.className = safeClassName;

              try {
                await fsMod.setDoc(ref, createPayload);
              } catch (createErr) {
                const errCode = (createErr as { code?: string })?.code;
                if (errCode === 'permission-denied') {
                  await fsMod.updateDoc(ref, updatePayload);
                } else {
                  throw createErr;
                }
              }
            }

            await syncStudyActivityForUser(targetUser);
          } catch (err) {
            try {
              const { clientMod } = await loadFirebaseModules();
              clientMod.handleFirestoreError(err, clientMod.OperationType.WRITE, docPath);
            } catch {
              // Structured error logged
            }
          }
        });

      progressWriteQueueRef.current.set(queueKey, currentTask);
      await currentTask;
    },
    [ensureUserProfileDoc, loadFirebaseModules, syncStudyActivityForUser],
  );

  const toggleBookmarkForUser = useCallback(
    async (
      targetUser: User,
      item: BookmarkInputItem,
      options: { forceAdd?: boolean } = {},
    ): Promise<'added' | 'removed' | 'unchanged'> => {
      const safeId = sanitizeFirestoreId(item.chapterKey);
      const path = `users/${targetUser.uid}/bookmarks/${safeId}`;
      const alreadyLocal = bookmarksRef.current.some(
        (b) => b.chapterKey === safeId || b.chapterKey === item.chapterKey,
      );

      try {
        const profileReady = await ensureUserProfileDoc(targetUser);
        if (!profileReady) return 'unchanged';
        const { fsMod, clientMod } = await loadFirebaseModules();
        const db = clientMod.getFirestoreDb();
        const bmRef = fsMod.doc(db, 'users', targetUser.uid, 'bookmarks', safeId);

        const existingSnap = await fsMod.getDoc(bmRef);
        const existsInCloud = existingSnap.exists();

        if (existsInCloud && !options.forceAdd) {
          setBookmarks((prev) =>
            prev.filter((b) => b.chapterKey !== safeId && b.chapterKey !== item.chapterKey),
          );
          await fsMod.deleteDoc(bmRef);
          return 'removed';
        }

        if (!existsInCloud) {
          const safeTitle = (item.title || 'NCERT Chapter').trim().slice(0, 180) || 'NCERT Chapter';
          const safeHref = normalizeStoredHref(item.href).slice(0, 256) || '/';
          const safeSubjectName = (item.subjectName || '').trim().slice(0, 80);
          const safeClassName = (item.className || '').trim().slice(0, 64);

          const optimisticRecord: BookmarkRecord = {
            id: safeId,
            chapterKey: safeId,
            title: safeTitle,
            href: safeHref,
            subjectName: safeSubjectName,
            className: safeClassName,
            priority: 'normal',
            createdAtIso: new Date().toISOString(),
          };
          if (!alreadyLocal) {
            setBookmarks((prev) => [optimisticRecord, ...prev]);
          }

          const payload: Record<string, unknown> = {
            userId: targetUser.uid,
            chapterKey: safeId,
            title: safeTitle,
            href: safeHref,
            priority: 'normal',
            createdAt: fsMod.serverTimestamp(),
            updatedAt: fsMod.serverTimestamp(),
          };
          if (safeSubjectName) payload.subjectName = safeSubjectName;
          if (safeClassName) payload.className = safeClassName;

          await fsMod.setDoc(bmRef, payload);
          await syncStudyActivityForUser(targetUser);
          return 'added';
        }

        return 'unchanged';
      } catch (err) {
        try {
          const { clientMod } = await loadFirebaseModules();
          clientMod.handleFirestoreError(err, clientMod.OperationType.WRITE, path);
        } catch {
          // Structured error logged
        }
        return 'unchanged';
      }
    },
    [ensureUserProfileDoc, loadFirebaseModules, syncStudyActivityForUser],
  );

  const recordQuizAttemptForUser = useCallback(
    async (targetUser: User, attempt: QuizAttemptInput): Promise<boolean> => {
      const attemptId = sanitizeFirestoreId(
        `att_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
      );
      const safeTotal = Math.max(1, Math.min(200, Math.round(attempt.total)));
      const safeScore = Math.max(0, Math.min(safeTotal, Math.round(attempt.score)));
      const safeWrong =
        typeof attempt.wrongCount === 'number'
          ? Math.max(0, Math.min(safeTotal, Math.round(attempt.wrongCount)))
          : undefined;
      const safeSkipped =
        typeof attempt.skippedCount === 'number'
          ? Math.max(0, Math.min(safeTotal, Math.round(attempt.skippedCount)))
          : undefined;
      const safeDuration =
        typeof attempt.durationSeconds === 'number'
          ? Math.max(0, Math.min(14400, Math.round(attempt.durationSeconds)))
          : undefined;
      const safeAccuracy = Math.max(0, Math.min(100, Math.round(attempt.accuracyPercent)));

      const optimisticRecord: QuizAttemptRecord = {
        id: attemptId,
        ...attempt,
        chapterKey: sanitizeFirestoreId(attempt.chapterKey),
        score: safeScore,
        total: safeTotal,
        wrongCount: safeWrong,
        skippedCount: safeSkipped,
        durationSeconds: safeDuration,
        accuracyPercent: safeAccuracy,
        createdAtIso: new Date().toISOString(),
      };
      setQuizAttempts((prev) => [optimisticRecord, ...prev].slice(0, 100));

      const path = `users/${targetUser.uid}/quiz_attempts/${attemptId}`;
      try {
        const profileReady = await ensureUserProfileDoc(targetUser);
        if (!profileReady) return false;
        const { fsMod, clientMod } = await loadFirebaseModules();
        const payload: Record<string, unknown> = {
          userId: targetUser.uid,
          chapterKey: sanitizeFirestoreId(attempt.chapterKey),
          tier: attempt.tier,
          score: safeScore,
          total: safeTotal,
          accuracyPercent: safeAccuracy,
          status: 'completed',
          createdAt: fsMod.serverTimestamp(),
        };
        if (attempt.quizId) {
          payload.quizId = sanitizeFirestoreId(attempt.quizId);
        }
        if (attempt.quizTitle && attempt.quizTitle.trim()) {
          payload.quizTitle = attempt.quizTitle.trim().slice(0, 180);
        }
        if (typeof safeDuration === 'number') {
          payload.durationSeconds = safeDuration;
        }
        if (typeof safeWrong === 'number') {
          payload.wrongCount = safeWrong;
        }
        if (typeof safeSkipped === 'number') {
          payload.skippedCount = safeSkipped;
        }

        await fsMod.setDoc(
          fsMod.doc(clientMod.getFirestoreDb(), 'users', targetUser.uid, 'quiz_attempts', attemptId),
          payload,
        );
        await syncStudyActivityForUser(targetUser);
        return true;
      } catch (err) {
        try {
          const { clientMod } = await loadFirebaseModules();
          clientMod.handleFirestoreError(err, clientMod.OperationType.CREATE, path);
        } catch {
          // Structured error logged
        }
        return false;
      }
    },
    [ensureUserProfileDoc, loadFirebaseModules, syncStudyActivityForUser],
  );

  /**
   * Lazily initializes Firebase Auth + the `(default)` Firestore database
   * ONLY when a user explicitly signs in or returns with an active session hint.
   * Anonymous visitors and search/AI crawlers incur zero Firebase XHRs or auth iframes.
   */
  const ensureFirebaseActivated = useCallback(async (): Promise<FirebaseRuntimeModules> => {
    const mods = await loadFirebaseModules();
    if (authListenerAttachedRef.current) {
      return mods;
    }
    authListenerAttachedRef.current = true;

    const { authMod, fsMod, clientMod } = mods;
    const auth = clientMod.getFirebaseAuth();

    void clientMod.testFirestoreConnection();

    unsubRef.current.auth = authMod.onAuthStateChanged(auth, async (nextUser) => {
      // Clean up prior authenticated user listeners
      unsubRef.current.profile?.();
      unsubRef.current.progress?.();
      unsubRef.current.bookmarks?.();
      unsubRef.current.attempts?.();
      unsubRef.current.profile = null;
      unsubRef.current.progress = null;
      unsubRef.current.bookmarks = null;
      unsubRef.current.attempts = null;

      if (!nextUser) {
        safeRemoveLocal(STORAGE_KEYS.authSession);
        resetUserScopedState();
        setUser(null);
        setAuthReady(true);
        return;
      }

      safeWriteLocal(STORAGE_KEYS.authSession, '1');
      setUserDataLoaded(false);

      // Ensure parent UserProfile document exists BEFORE exposing authenticated user state
      // so subcollection writes (`progress`, `bookmarks`, `quiz_attempts`) always satisfy Master Gate.
      await ensureUserProfileDoc(nextUser);

      setUser(nextUser);
      setAuthReady(true);

      const db = clientMod.getFirestoreDb();
      const loadedFlags = {
        profile: false,
        progress: false,
        bookmarks: false,
        attempts: false,
      };
      const markSectionLoaded = (key: keyof typeof loadedFlags) => {
        loadedFlags[key] = true;
        if (
          loadedFlags.profile &&
          loadedFlags.progress &&
          loadedFlags.bookmarks &&
          loadedFlags.attempts
        ) {
          setUserDataLoaded(true);
        }
      };

      // 1. Live User Profile, Study Goal & Streak Analytics listener (`users/{uid}`)
      const profilePath = `users/${nextUser.uid}`;
      unsubRef.current.profile = fsMod.onSnapshot(
        fsMod.doc(db, 'users', nextUser.uid),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            const syncedDailyTarget =
              typeof data.dailyTarget === 'number' && Number.isFinite(data.dailyTarget)
                ? Math.max(1, Math.min(10, Math.round(data.dailyTarget)))
                : DEFAULT_STUDY_GOAL.dailyTarget;
            const syncedFocusClass = sanitizeFocusClassSlug(data.focusClassSlug);
            setStudyGoal({
              dailyTarget: syncedDailyTarget,
              focusClassSlug: syncedFocusClass,
            });

            const syncedDates = Array.isArray(data.recentActivityDates)
              ? data.recentActivityDates.filter((d: unknown): d is string => isValidDateKey(d)).slice(0, 90)
              : [];

            const syncedAnalytics: UserAnalyticsSummary = {
              currentStreak:
                typeof data.currentStreak === 'number' && Number.isFinite(data.currentStreak)
                  ? Math.max(0, Math.round(data.currentStreak))
                  : 0,
              longestStreak:
                typeof data.longestStreak === 'number' && Number.isFinite(data.longestStreak)
                  ? Math.max(0, Math.round(data.longestStreak))
                  : 0,
              totalStudyActions:
                typeof data.totalStudyActions === 'number' && Number.isFinite(data.totalStudyActions)
                  ? Math.max(0, Math.round(data.totalStudyActions))
                  : 0,
              todayDate: isValidDateKey(data.todayDate) ? data.todayDate : '',
              todayActionsCount:
                typeof data.todayActionsCount === 'number' && Number.isFinite(data.todayActionsCount)
                  ? Math.max(0, Math.round(data.todayActionsCount))
                  : 0,
              lastActiveDate: isValidDateKey(data.lastActiveDate) ? data.lastActiveDate : '',
              recentActivityDates: syncedDates,
            };
            userAnalyticsRef.current = syncedAnalytics;
            setUserAnalytics(syncedAnalytics);
            setActivityDates(syncedDates);
          } else {
            setStudyGoal(DEFAULT_STUDY_GOAL);
            userAnalyticsRef.current = DEFAULT_USER_ANALYTICS;
            setUserAnalytics(DEFAULT_USER_ANALYTICS);
            setActivityDates([]);
          }
          markSectionLoaded('profile');
        },
        (err) => {
          markSectionLoaded('profile');
          try {
            clientMod.handleFirestoreError(err, clientMod.OperationType.GET, profilePath);
          } catch {
            // Structured error logged
          }
        },
      );

      // 2. Live Reading Progress listener (`users/{uid}/progress`)
      const progressPath = `users/${nextUser.uid}/progress`;
      unsubRef.current.progress = fsMod.onSnapshot(
        fsMod.query(
          fsMod.collection(db, progressPath),
          fsMod.where('userId', '==', nextUser.uid),
          fsMod.limit(100),
        ),
        (snap) => {
          const items: StudyProgressRecord[] = snap.docs
            .map((d) => {
              const data = d.data();
              const rawMed =
                typeof data.medium === 'string' ? data.medium.toLowerCase() : DEFAULT_LANG;
              const safeMedium: ContentMedium = isContentMedium(rawMed)
                ? (rawMed as ContentMedium)
                : DEFAULT_LANG;
              const subjectSlug = String(data.subjectSlug ?? '');
              const classSlug = String(data.classSlug ?? '');
              return {
                chapterKey: String(data.chapterKey ?? d.id),
                medium: safeMedium,
                classSlug,
                subjectSlug,
                chapterSlug: String(data.chapterSlug ?? ''),
                chapterTitle: String(data.chapterTitle ?? ''),
                subjectName:
                  typeof data.subjectName === 'string' && data.subjectName.trim()
                    ? data.subjectName.trim()
                    : titleCaseSlug(subjectSlug),
                className:
                  typeof data.className === 'string' && data.className.trim()
                    ? data.className.trim()
                    : titleCaseSlug(classSlug),
                lastModule: (data.lastModule ?? 'overview') as ModuleSlug,
                percentComplete: Number(data.percentComplete ?? 0),
                completed: Boolean(data.completed),
                updatedAtIso:
                  data.updatedAt && typeof data.updatedAt.toDate === 'function'
                    ? data.updatedAt.toDate().toISOString()
                    : new Date().toISOString(),
              };
            })
            .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));

          setProgressList(items);
          markSectionLoaded('progress');
        },
        (err) => {
          markSectionLoaded('progress');
          try {
            clientMod.handleFirestoreError(err, clientMod.OperationType.LIST, progressPath);
          } catch {
            // Structured error logged
          }
        },
      );

      // 3. Live Bookmarks + Priorities + Notes listener (`users/{uid}/bookmarks`)
      const bookmarksPath = `users/${nextUser.uid}/bookmarks`;
      unsubRef.current.bookmarks = fsMod.onSnapshot(
        fsMod.query(
          fsMod.collection(db, bookmarksPath),
          fsMod.where('userId', '==', nextUser.uid),
          fsMod.limit(100),
        ),
        (snap) => {
          const nextPriorities: Record<string, BookmarkPriority> = {};
          const nextNotes: Record<string, string> = {};
          const items: BookmarkRecord[] = snap.docs
            .map((d) => {
              const data = d.data();
              const key = String(data.chapterKey ?? d.id);
              const priority = sanitizePriority(data.priority);
              const note = typeof data.note === 'string' ? data.note.slice(0, 220) : '';
              nextPriorities[key] = priority;
              if (note.trim()) {
                nextNotes[key] = note;
              }
              return {
                id: d.id,
                chapterKey: key,
                title: String(data.title ?? ''),
                href: normalizeStoredHref(data.href),
                subjectName: typeof data.subjectName === 'string' ? data.subjectName : '',
                className: typeof data.className === 'string' ? data.className : '',
                priority,
                note: note || undefined,
                createdAtIso:
                  data.createdAt && typeof data.createdAt.toDate === 'function'
                    ? data.createdAt.toDate().toISOString()
                    : new Date().toISOString(),
              };
            })
            .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

          setBookmarks(items);
          setBookmarkPriorities(nextPriorities);
          setBookmarkNotes(nextNotes);
          markSectionLoaded('bookmarks');
        },
        (err) => {
          markSectionLoaded('bookmarks');
          try {
            clientMod.handleFirestoreError(err, clientMod.OperationType.LIST, bookmarksPath);
          } catch {
            // Structured error logged
          }
        },
      );

      // 4. Live Quiz Attempts listener (`users/{uid}/quiz_attempts`)
      const attemptsPath = `users/${nextUser.uid}/quiz_attempts`;
      unsubRef.current.attempts = fsMod.onSnapshot(
        fsMod.query(
          fsMod.collection(db, attemptsPath),
          fsMod.where('userId', '==', nextUser.uid),
          fsMod.limit(100),
        ),
        (snap) => {
          const items: QuizAttemptRecord[] = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                chapterKey: String(data.chapterKey ?? ''),
                chapterTitle: String(data.quizTitle ?? data.chapterKey ?? '').replace(/_/g, ' '),
                quizId: typeof data.quizId === 'string' ? data.quizId : undefined,
                quizTitle: typeof data.quizTitle === 'string' ? data.quizTitle : undefined,
                tier: (data.tier ?? 'foundation') as QuizTierId,
                score: Number(data.score ?? 0),
                total: Number(data.total ?? 1),
                wrongCount: typeof data.wrongCount === 'number' ? data.wrongCount : undefined,
                skippedCount: typeof data.skippedCount === 'number' ? data.skippedCount : undefined,
                durationSeconds:
                  typeof data.durationSeconds === 'number' ? data.durationSeconds : undefined,
                accuracyPercent: Number(data.accuracyPercent ?? 0),
                createdAtIso:
                  data.createdAt && typeof data.createdAt.toDate === 'function'
                    ? data.createdAt.toDate().toISOString()
                    : new Date().toISOString(),
              };
            })
            .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

          setQuizAttempts(items);
          markSectionLoaded('attempts');
        },
        (err) => {
          markSectionLoaded('attempts');
          try {
            clientMod.handleFirestoreError(err, clientMod.OperationType.LIST, attemptsPath);
          } catch {
            // Structured error logged
          }
        },
      );
    });

    return mods;
  }, [loadFirebaseModules, ensureUserProfileDoc, resetUserScopedState]);

  // Hydrate UI preferences, purge any legacy anonymous analytics storage, and restore Firebase session ONLY if previously signed in
  useEffect(() => {
    let active = true;
    const isDarkDom = document.documentElement.classList.contains('dark');
    const savedTheme = safeReadLocal<ThemeMode | null>(STORAGE_KEYS.theme, null);
    const initial: ThemeMode = savedTheme ?? (isDarkDom ? 'dark' : 'light');
    syncDocumentTheme(initial);

    // Purge any legacy unauthenticated localStorage analytics keys so visitors start strictly clean
    for (const legacyKey of LEGACY_ANONYMOUS_USER_KEYS) {
      safeRemoveLocal(legacyKey);
    }
    clearLegacyQuizStorage();

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;
    const handleSystemThemeChange = (e: MediaQueryListEvent) => {
      const explicitTheme = safeReadLocal<ThemeMode | null>(STORAGE_KEYS.theme, null);
      if (explicitTheme) return;
      const next: ThemeMode = e.matches ? 'dark' : 'light';
      syncDocumentTheme(next);
      setTheme(next);
    };
    if (mediaQuery && typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleSystemThemeChange);
    }

    const hasPriorAuthSession =
      safeReadLocal<string | null>(STORAGE_KEYS.authSession, null) === '1';

    let storedLang: MediumId = DEFAULT_LANG;
    try {
      storedLang = normalizePreferredLang(window.localStorage.getItem(LANG_STORAGE_KEY));
    } catch {
      storedLang = DEFAULT_LANG;
    }

    const cachedCatalog = safeReadLocal<CachedCatalogEnvelope | null>(
      STORAGE_KEYS.catalogCache,
      null,
    );
    const hasFreshCatalog =
      Boolean(cachedCatalog?.data?.items) &&
      typeof cachedCatalog?.fetchedAt === 'number' &&
      Date.now() - cachedCatalog.fetchedAt < CATALOG_CACHE_TTL_MS;

    const savedFontRaw = safeReadLocal<number | string>(STORAGE_KEYS.fontOffset, 0);
    const initialFontOffset = clampFontOffset(Number(savedFontRaw));
    syncDocumentFontOffset(initialFontOffset);

    queueMicrotask(() => {
      if (!active) return;
      setTheme(initial);
      setFontOffset(initialFontOffset);
      setActiveLangState(storedLang);
      setLangHydrated(true);
      if (cachedCatalog?.data && Array.isArray(cachedCatalog.data.items)) {
        setCatalog(cachedCatalog.data);
      }
      if (!hasPriorAuthSession) {
        setAuthReady(true);
      }
    });

    const isCrawler = isAutomatedCrawler();
    if (!isCrawler && !hasFreshCatalog) {
      void fetch('/api/catalog', { cache: 'no-cache' })
        .then((res) => (res.ok ? (res.json() as Promise<CatalogManifestResponse>) : null))
        .then((data) => {
          if (!active || !data || !Array.isArray(data.items)) return;
          setCatalog(data);
          safeWriteLocal<CachedCatalogEnvelope>(STORAGE_KEYS.catalogCache, {
            fetchedAt: Date.now(),
            data,
          });
        })
        .catch(() => {
          // Offline or transient network error: keep cached catalog intact
        });
    }

    if (!isCrawler) {
      try {
        const url = new URL(window.location.href);
        const marketingParams = [
          'utm_source',
          'utm_medium',
          'utm_campaign',
          'utm_term',
          'utm_content',
          'gclid',
          'fbclid',
          'source',
        ];
        let modified = false;
        for (const param of marketingParams) {
          if (url.searchParams.has(param)) {
            url.searchParams.delete(param);
            modified = true;
          }
        }
        if (modified) {
          window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        }
      } catch {
        // Ignore URL parsing errors
      }
    }

    if (!isCrawler && hasPriorAuthSession) {
      void ensureFirebaseActivated();
    }

    const currentUnsubs = unsubRef.current;
    return () => {
      active = false;
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      if (mediaQuery && typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleSystemThemeChange);
      }
      currentUnsubs.auth?.();
      currentUnsubs.profile?.();
      currentUnsubs.progress?.();
      currentUnsubs.bookmarks?.();
      currentUnsubs.attempts?.();
      currentUnsubs.auth = null;
      currentUnsubs.profile = null;
      currentUnsubs.progress = null;
      currentUnsubs.bookmarks = null;
      currentUnsubs.attempts = null;
      authListenerAttachedRef.current = false;
    };
  }, [ensureFirebaseActivated]);

  const setActiveLang = useCallback(
    (nextLang: MediumId) => {
      const normalized = normalizePreferredLang(nextLang);
      setActiveLangState(normalized);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(LANG_STORAGE_KEY, normalized);
        } catch {
          // Ignore storage quota / private mode errors
        }
      }
      if (user) {
        void (async () => {
          const path = `users/${user.uid}`;
          try {
            const profileReady = await ensureUserProfileDoc(user);
            if (!profileReady) return;
            const { fsMod, clientMod } = await loadFirebaseModules();
            await fsMod.updateDoc(fsMod.doc(clientMod.getFirestoreDb(), 'users', user.uid), {
              preferredMedium: normalized,
              updatedAt: fsMod.serverTimestamp(),
            });
          } catch (err) {
            try {
              const { clientMod } = await loadFirebaseModules();
              clientMod.handleFirestoreError(err, clientMod.OperationType.UPDATE, path);
            } catch {
              // Structured error logged
            }
          }
        })();
      }
    },
    [user, ensureUserProfileDoc, loadFirebaseModules],
  );

  const availableMediums = useMemo<MediumId[]>(() => {
    const set = new Set<MediumId>([DEFAULT_LANG]);
    if (catalog?.availableMediums) {
      for (const m of catalog.availableMediums) {
        set.add(normalizePreferredLang(m));
      }
    }
    return SUPPORTED_MEDIUMS.filter((m) => set.has(m));
  }, [catalog]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'light' ? 'dark' : 'light';
      syncDocumentTheme(next);
      safeWriteLocal(STORAGE_KEYS.theme, next);
      return next;
    });
  }, []);

  const increaseFont = useCallback(() => {
    setFontOffset((prev) => {
      const next = clampFontOffset(prev + 1);
      syncDocumentFontOffset(next);
      safeWriteLocal(STORAGE_KEYS.fontOffset, next);
      return next;
    });
  }, []);

  const decreaseFont = useCallback(() => {
    setFontOffset((prev) => {
      const next = clampFontOffset(prev - 1);
      syncDocumentFontOffset(next);
      safeWriteLocal(STORAGE_KEYS.fontOffset, next);
      return next;
    });
  }, []);

  const resetFont = useCallback(() => {
    setFontOffset(0);
    syncDocumentFontOffset(0);
    safeWriteLocal(STORAGE_KEYS.fontOffset, 0);
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const { authMod, clientMod } = await ensureFirebaseActivated();
      const credential = await authMod.signInWithPopup(
        clientMod.getFirebaseAuth(),
        clientMod.getGoogleProvider(),
      );
      safeWriteLocal(STORAGE_KEYS.authSession, '1');

      const signedInUser = credential.user;
      const pending = pendingActionRef.current;
      pendingActionRef.current = null;
      setAuthPrompt((prev) => ({ ...prev, open: false }));

      if (signedInUser && pending) {
        await ensureUserProfileDoc(signedInUser);
        if (pending.type === 'bookmark') {
          const outcome = await toggleBookmarkForUser(signedInUser, pending.item, {
            forceAdd: true,
          });
          if (outcome === 'added') {
            showToast(`Saved "${pending.item.title}" to your account`);
          } else {
            showToast(`"${pending.item.title}" is already in your Saved list`);
          }
        } else if (pending.type === 'toggle-complete') {
          await upsertProgressForUser(
            signedInUser,
            {
              ...pending.entry,
              completed: true,
              percentComplete: 100,
            },
            { explicitToggle: true },
          );
          showToast(`Marked "${pending.entry.chapterTitle}" as completed`);
        } else if (pending.type === 'save-quiz') {
          const ok = await recordQuizAttemptForUser(signedInUser, pending.attempt);
          if (ok) {
            showToast('Quiz score & streak synced to your account');
          }
        }
      }
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sign in with Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Sign-in popup could not complete. Please allow popups and try again.');
      }
      return false;
    } finally {
      setSigningIn(false);
    }
  }, [
    ensureFirebaseActivated,
    ensureUserProfileDoc,
    toggleBookmarkForUser,
    upsertProgressForUser,
    recordQuizAttemptForUser,
    showToast,
  ]);

  const signOutUser = useCallback(async () => {
    safeRemoveLocal(STORAGE_KEYS.authSession);
    pendingActionRef.current = null;
    setAuthPrompt((prev) => ({ ...prev, open: false }));
    resetUserScopedState();
    if (!firebasePromiseRef.current) {
      setUser(null);
      return;
    }
    try {
      const { authMod, clientMod } = await loadFirebaseModules();
      await authMod.signOut(clientMod.getFirebaseAuth());
    } catch {
      setUser(null);
    }
  }, [loadFirebaseModules, resetUserScopedState]);

  const recordChapterVisit = useCallback(
    async (entry: Omit<StudyProgressRecord, 'updatedAtIso'>) => {
      if (!user) return;
      await upsertProgressForUser(user, entry, { explicitToggle: false });
    },
    [user, upsertProgressForUser],
  );

  const toggleChapterComplete = useCallback(
    async (entry: Omit<StudyProgressRecord, 'updatedAtIso'>): Promise<boolean> => {
      if (!user) {
        openAuthPrompt('progress', entry.chapterTitle, {
          type: 'toggle-complete',
          entry,
        });
        return false;
      }
      const safeKey = sanitizeFirestoreId(entry.chapterKey);
      const existing = progressListRef.current.find(
        (p) => p.chapterKey === safeKey || p.chapterKey === entry.chapterKey,
      );
      const nextCompleted = !(existing?.completed ?? entry.completed);
      await upsertProgressForUser(
        user,
        {
          ...entry,
          completed: nextCompleted,
          percentComplete: nextCompleted ? 100 : 40,
        },
        { explicitToggle: true },
      );
      return true;
    },
    [user, openAuthPrompt, upsertProgressForUser],
  );

  const isBookmarked = useCallback(
    (chapterKey: string) => {
      if (!user) return false;
      const safeKey = sanitizeFirestoreId(chapterKey);
      return bookmarks.some((b) => b.chapterKey === chapterKey || b.chapterKey === safeKey);
    },
    [user, bookmarks],
  );

  const toggleBookmark = useCallback(
    async (item: BookmarkInputItem): Promise<boolean> => {
      if (!user) {
        openAuthPrompt('bookmark', item.title, {
          type: 'bookmark',
          item,
        });
        return false;
      }
      const outcome = await toggleBookmarkForUser(user, item);
      if (outcome === 'added') {
        showToast(`Saved "${item.title}"`);
      }
      return outcome !== 'unchanged';
    },
    [user, openAuthPrompt, toggleBookmarkForUser, showToast],
  );

  const setBookmarkPriority = useCallback(
    async (chapterKey: string, priority: BookmarkPriority) => {
      if (!user) {
        openAuthPrompt('bookmark');
        return;
      }
      const safeId = sanitizeFirestoreId(chapterKey);
      const safePriority = sanitizePriority(priority);
      setBookmarkPriorities((prev) => ({ ...prev, [safeId]: safePriority, [chapterKey]: safePriority }));

      const path = `users/${user.uid}/bookmarks/${safeId}`;
      try {
        const profileReady = await ensureUserProfileDoc(user);
        if (!profileReady) return;
        const { fsMod, clientMod } = await loadFirebaseModules();
        await fsMod.updateDoc(
          fsMod.doc(clientMod.getFirestoreDb(), 'users', user.uid, 'bookmarks', safeId),
          {
            priority: safePriority,
            updatedAt: fsMod.serverTimestamp(),
          },
        );
      } catch (err) {
        try {
          const { clientMod } = await loadFirebaseModules();
          clientMod.handleFirestoreError(err, clientMod.OperationType.UPDATE, path);
        } catch {
          // Structured error logged
        }
      }
    },
    [user, openAuthPrompt, ensureUserProfileDoc, loadFirebaseModules],
  );

  const setBookmarkNote = useCallback(
    async (chapterKey: string, note: string) => {
      if (!user) {
        openAuthPrompt('bookmark');
        return;
      }
      const safeId = sanitizeFirestoreId(chapterKey);
      const trimmed = note.slice(0, 220);
      setBookmarkNotes((prev) => {
        const next = { ...prev };
        if (trimmed.trim()) {
          next[safeId] = trimmed;
          next[chapterKey] = trimmed;
        } else {
          delete next[safeId];
          delete next[chapterKey];
        }
        return next;
      });

      const path = `users/${user.uid}/bookmarks/${safeId}`;
      try {
        const profileReady = await ensureUserProfileDoc(user);
        if (!profileReady) return;
        const { fsMod, clientMod } = await loadFirebaseModules();
        await fsMod.updateDoc(
          fsMod.doc(clientMod.getFirestoreDb(), 'users', user.uid, 'bookmarks', safeId),
          {
            note: trimmed,
            updatedAt: fsMod.serverTimestamp(),
          },
        );
      } catch (err) {
        try {
          const { clientMod } = await loadFirebaseModules();
          clientMod.handleFirestoreError(err, clientMod.OperationType.UPDATE, path);
        } catch {
          // Structured error logged
        }
      }
    },
    [user, openAuthPrompt, ensureUserProfileDoc, loadFirebaseModules],
  );

  const updateStudyGoal = useCallback(
    async (patch: Partial<StudyGoalSettings>) => {
      if (!user) {
        openAuthPrompt('goal');
        return;
      }
      const next: StudyGoalSettings = {
        dailyTarget:
          typeof patch.dailyTarget === 'number' && Number.isFinite(patch.dailyTarget)
            ? Math.max(1, Math.min(10, Math.round(patch.dailyTarget)))
            : studyGoal.dailyTarget,
        focusClassSlug:
          typeof patch.focusClassSlug === 'string' && patch.focusClassSlug.trim()
            ? sanitizeFocusClassSlug(patch.focusClassSlug)
            : studyGoal.focusClassSlug,
      };
      setStudyGoal(next);

      const path = `users/${user.uid}`;
      try {
        const profileReady = await ensureUserProfileDoc(user);
        if (!profileReady) return;
        const { fsMod, clientMod } = await loadFirebaseModules();
        await fsMod.updateDoc(fsMod.doc(clientMod.getFirestoreDb(), 'users', user.uid), {
          dailyTarget: next.dailyTarget,
          focusClassSlug: next.focusClassSlug,
          updatedAt: fsMod.serverTimestamp(),
        });
      } catch (err) {
        try {
          const { clientMod } = await loadFirebaseModules();
          clientMod.handleFirestoreError(err, clientMod.OperationType.UPDATE, path);
        } catch {
          // Structured error logged
        }
      }
    },
    [user, studyGoal, openAuthPrompt, ensureUserProfileDoc, loadFirebaseModules],
  );

  const recordQuizAttempt = useCallback(
    async (attempt: QuizAttemptInput): Promise<boolean> => {
      if (!user) return false;
      return recordQuizAttemptForUser(user, attempt);
    },
    [user, recordQuizAttemptForUser],
  );

  const promptSignInForQuizSave = useCallback(
    (attempt: QuizAttemptInput) => {
      openAuthPrompt('quiz', attempt.quizTitle || attempt.chapterTitle, {
        type: 'save-quiz',
        attempt,
      });
    },
    [openAuthPrompt],
  );

  const latestReading = user ? (progressList[0] ?? null) : null;

  const progressMap = useMemo(() => {
    const map = new Map<string, { record: StudyProgressRecord; rank: number }>();
    if (!user) return map;
    progressList.forEach((rec, idx) => {
      map.set(rec.chapterKey, { record: rec, rank: idx });
    });
    return map;
  }, [user, progressList]);

  const getChapterReadingStatus = useCallback(
    (chapterKey: string): ChapterReadingStatus => {
      if (!user) {
        return {
          status: 'none',
          isCurrent: false,
          isRecent: false,
          percentComplete: 0,
        };
      }
      const hit =
        progressMap.get(chapterKey) ?? progressMap.get(sanitizeFirestoreId(chapterKey));
      if (!hit) {
        return {
          status: 'none',
          isCurrent: false,
          isRecent: false,
          percentComplete: 0,
        };
      }
      return {
        status: hit.record.completed ? 'completed' : 'reading',
        isCurrent: hit.rank === 0,
        isRecent: hit.rank < 8,
        percentComplete: hit.record.percentComplete,
        lastModule: hit.record.lastModule,
        updatedAtIso: hit.record.updatedAtIso,
      };
    },
    [user, progressMap],
  );

  const value = useMemo<StudyContextValue>(
    () => ({
      theme,
      toggleTheme,
      fontOffset,
      minFontOffset: MIN_FONT_OFFSET,
      maxFontOffset: MAX_FONT_OFFSET,
      increaseFont,
      decreaseFont,
      resetFont,
      activeLang,
      langHydrated,
      setActiveLang,
      catalog,
      availableMediums,
      user,
      authReady,
      userDataLoaded,
      signingIn,
      authError,
      authPrompt,
      actionToast,
      openAuthPrompt,
      closeAuthPrompt,
      dismissActionToast,
      signInWithGoogle,
      signOutUser,
      progressList,
      latestReading,
      bookmarks,
      bookmarkPriorities,
      bookmarkNotes,
      studyGoal,
      activityDates,
      userAnalytics,
      quizAttempts,
      getChapterReadingStatus,
      recordChapterVisit,
      toggleChapterComplete,
      toggleBookmark,
      isBookmarked,
      setBookmarkPriority,
      setBookmarkNote,
      updateStudyGoal,
      recordQuizAttempt,
      promptSignInForQuizSave,
    }),
    [
      theme,
      toggleTheme,
      fontOffset,
      increaseFont,
      decreaseFont,
      resetFont,
      activeLang,
      langHydrated,
      setActiveLang,
      catalog,
      availableMediums,
      user,
      authReady,
      userDataLoaded,
      signingIn,
      authError,
      authPrompt,
      actionToast,
      openAuthPrompt,
      closeAuthPrompt,
      dismissActionToast,
      signInWithGoogle,
      signOutUser,
      progressList,
      latestReading,
      bookmarks,
      bookmarkPriorities,
      bookmarkNotes,
      studyGoal,
      activityDates,
      userAnalytics,
      quizAttempts,
      getChapterReadingStatus,
      recordChapterVisit,
      toggleChapterComplete,
      toggleBookmark,
      isBookmarked,
      setBookmarkPriority,
      setBookmarkNote,
      updateStudyGoal,
      recordQuizAttempt,
      promptSignInForQuizSave,
    ],
  );

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
}

export function useStudyApp(): StudyContextValue {
  const ctx = useContext(StudyContext);
  if (!ctx) {
    throw new Error('useStudyApp must be used within StudyAppProvider');
  }
  return ctx;
}
