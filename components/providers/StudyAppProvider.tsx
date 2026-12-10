'use client';

import React, {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { RefreshCw } from 'lucide-react';
import type { User } from 'firebase/auth';
import { sanitizeFirestoreId } from '@/lib/firebase/validation';
import {
  DEFAULT_LANG,
  LANG_STORAGE_KEY,
  SUPPORTED_MEDIUMS,
  isContentMedium,
  normalizePreferredLang,
} from '@/lib/i18n/languages';
import {
  forceCleanWorkspaceReload,
  isVersionOrChunkError,
  triggerSeamlessVersionReload,
} from '@/lib/pwa/version-recovery';
import { toLocalDateKey } from '@/lib/study/analytics';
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
} from '@/lib/types/curriculum';

const STORAGE_KEYS = {
  theme: 'ncert_plus_theme',
  progress: 'ncert_plus_progress_v1',
  bookmarks: 'ncert_plus_bookmarks_v1',
  attempts: 'ncert_plus_attempts_v1',
  authSession: 'ncert_plus_auth_session_v1',
  bookmarkPriorities: 'ncert_plus_bookmark_priorities_v1',
  bookmarkNotes: 'ncert_plus_bookmark_notes_v1',
  studyGoal: 'ncert_plus_study_goal_v1',
  activityDates: 'ncert_plus_activity_dates_v1',
  catalogCache: 'ncert_catalog_manifest_v1',
};

const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000;

interface CachedCatalogEnvelope {
  fetchedAt: number;
  data: CatalogManifestResponse;
}

const DEFAULT_STUDY_GOAL: StudyGoalSettings = {
  dailyTarget: 2,
  focusClassSlug: 'all',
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

interface StudyContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  activeLang: MediumId;
  langHydrated: boolean;
  setActiveLang: (lang: MediumId) => void;
  catalog: CatalogManifestResponse | null;
  availableMediums: MediumId[];
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  progressList: StudyProgressRecord[];
  latestReading: StudyProgressRecord | null;
  bookmarks: BookmarkRecord[];
  bookmarkPriorities: Record<string, BookmarkPriority>;
  bookmarkNotes: Record<string, string>;
  studyGoal: StudyGoalSettings;
  activityDates: string[];
  quizAttempts: QuizAttemptRecord[];
  getChapterReadingStatus: (chapterKey: string) => ChapterReadingStatus;
  recordChapterVisit: (entry: Omit<StudyProgressRecord, 'updatedAtIso'>) => Promise<void>;
  toggleChapterComplete: (entry: Omit<StudyProgressRecord, 'updatedAtIso'>) => Promise<void>;
  toggleBookmark: (item: {
    chapterKey: string;
    title: string;
    href: string;
    subjectName: string;
    className: string;
  }) => Promise<void>;
  isBookmarked: (chapterKey: string) => boolean;
  setBookmarkPriority: (chapterKey: string, priority: BookmarkPriority) => void;
  setBookmarkNote: (chapterKey: string, note: string) => void;
  updateStudyGoal: (patch: Partial<StudyGoalSettings>) => void;
  recordQuizAttempt: (attempt: {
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
  }) => Promise<void>;
}

const StudyContext = createContext<StudyContextValue | null>(null);

const VALID_MODULES = new Set<ModuleSlug>([
  'overview',
  'notes',
  'solutions',
  'important-questions',
  'quiz',
]);

const VALID_TIERS = new Set<QuizTierId>(['foundation', 'board', 'competitive']);

function normalizeStoredHref(raw: unknown): string {
  if (typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed) return '/';
  if (trimmed === '/en' || trimmed === '/en/') return '/';
  if (trimmed.startsWith('/en/')) return trimmed.slice(3) || '/';
  return trimmed;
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

function safeReadLocalArray<T>(
  key: string,
  sanitize: (item: unknown) => T | null,
): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const clean: T[] = [];
    for (const entry of parsed) {
      const normalized = sanitize(entry);
      if (normalized) clean.push(normalized);
    }
    return clean;
  } catch {
    return [];
  }
}

function sanitizeProgressRecord(raw: unknown): StudyProgressRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const chapterKey = typeof r.chapterKey === 'string' ? r.chapterKey.trim() : '';
  if (!chapterKey) return null;
  const lastModule: ModuleSlug =
    typeof r.lastModule === 'string' && VALID_MODULES.has(r.lastModule as ModuleSlug)
      ? (r.lastModule as ModuleSlug)
      : 'overview';
  const pct = typeof r.percentComplete === 'number' && Number.isFinite(r.percentComplete)
    ? Math.max(0, Math.min(100, Math.round(r.percentComplete)))
    : 0;
  const medium: ContentMedium =
    typeof r.medium === 'string' && isContentMedium(r.medium)
      ? (r.medium.toLowerCase() as ContentMedium)
      : DEFAULT_LANG;
  return {
    chapterKey,
    medium,
    classSlug: typeof r.classSlug === 'string' ? r.classSlug : '',
    subjectSlug: typeof r.subjectSlug === 'string' ? r.subjectSlug : '',
    chapterSlug: typeof r.chapterSlug === 'string' ? r.chapterSlug : '',
    chapterTitle: typeof r.chapterTitle === 'string' && r.chapterTitle ? r.chapterTitle : 'NCERT Chapter',
    subjectName: typeof r.subjectName === 'string' ? r.subjectName : '',
    className: typeof r.className === 'string' ? r.className : '',
    lastModule,
    percentComplete: pct,
    completed: Boolean(r.completed),
    updatedAtIso:
      typeof r.updatedAtIso === 'string' && r.updatedAtIso
        ? r.updatedAtIso
        : new Date().toISOString(),
  };
}

function sanitizeBookmarkRecord(raw: unknown): BookmarkRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const chapterKey =
    typeof r.chapterKey === 'string' && r.chapterKey.trim()
      ? r.chapterKey.trim()
      : typeof r.id === 'string' && r.id.trim()
        ? r.id.trim()
        : '';
  if (!chapterKey) return null;
  return {
    id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : chapterKey,
    chapterKey,
    title: typeof r.title === 'string' && r.title.trim() ? r.title.trim() : 'NCERT Chapter',
    href: normalizeStoredHref(r.href),
    subjectName: typeof r.subjectName === 'string' ? r.subjectName : '',
    className: typeof r.className === 'string' ? r.className : '',
    createdAtIso: typeof r.createdAtIso === 'string' ? r.createdAtIso : '',
  };
}

function sanitizeQuizAttemptRecord(raw: unknown): QuizAttemptRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : '';
  const chapterKey = typeof r.chapterKey === 'string' && r.chapterKey.trim() ? r.chapterKey.trim() : '';
  if (!id || !chapterKey) return null;
  const tier: QuizTierId =
    typeof r.tier === 'string' && VALID_TIERS.has(r.tier as QuizTierId)
      ? (r.tier as QuizTierId)
      : 'foundation';
  const total = typeof r.total === 'number' && Number.isFinite(r.total) ? Math.max(1, Math.round(r.total)) : 1;
  const score =
    typeof r.score === 'number' && Number.isFinite(r.score)
      ? Math.max(0, Math.min(total, Math.round(r.score)))
      : 0;
  const accuracyPercent =
    typeof r.accuracyPercent === 'number' && Number.isFinite(r.accuracyPercent)
      ? Math.max(0, Math.min(100, Math.round(r.accuracyPercent)))
      : Math.round((score / total) * 100);
  return {
    id,
    chapterKey,
    chapterTitle:
      typeof r.chapterTitle === 'string' && r.chapterTitle.trim()
        ? r.chapterTitle
        : chapterKey.replace(/_/g, ' '),
    quizId: typeof r.quizId === 'string' ? r.quizId : undefined,
    quizTitle: typeof r.quizTitle === 'string' ? r.quizTitle : undefined,
    tier,
    score,
    total,
    wrongCount: typeof r.wrongCount === 'number' ? r.wrongCount : undefined,
    skippedCount: typeof r.skippedCount === 'number' ? r.skippedCount : undefined,
    durationSeconds: typeof r.durationSeconds === 'number' ? r.durationSeconds : undefined,
    accuracyPercent,
    createdAtIso: typeof r.createdAtIso === 'string' ? r.createdAtIso : '',
  };
}

function safeReadStudyGoal(): StudyGoalSettings {
  const raw = safeReadLocal<Partial<StudyGoalSettings>>(STORAGE_KEYS.studyGoal, DEFAULT_STUDY_GOAL);
  return {
    dailyTarget:
      typeof raw.dailyTarget === 'number' && Number.isFinite(raw.dailyTarget)
        ? Math.max(1, Math.min(10, Math.round(raw.dailyTarget)))
        : DEFAULT_STUDY_GOAL.dailyTarget,
    focusClassSlug:
      typeof raw.focusClassSlug === 'string' && raw.focusClassSlug.trim()
        ? raw.focusClassSlug
        : DEFAULT_STUDY_GOAL.focusClassSlug,
  };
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

class FirestoreErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; recovering: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, recovering: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return {
      hasError: true,
      recovering: isVersionOrChunkError(error),
      message: error?.message || '',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Workspace boundary caught error:', error);
    if (isVersionOrChunkError(error)) {
      void triggerSeamlessVersionReload().then((reloaded) => {
        if (!reloaded) {
          this.setState({ recovering: false });
        }
      });
    }
  }

  render() {
    if (this.state.hasError) {
      if (this.state.recovering) {
        return (
          <div className="mx-auto my-16 max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
            <RefreshCw
              className="mx-auto h-6 w-6 animate-spin text-indigo-600 dark:text-indigo-400"
              aria-hidden="true"
            />
            <h2 className="mt-3 font-display text-base font-semibold">
              Updating to Latest Version
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              Refreshing your study workspace automatically. Your saved progress stays preserved.
            </p>
          </div>
        );
      }

      return (
        <div className="mx-auto my-12 max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
          <h2 className="font-display text-base sm:text-lg font-semibold">
            Workspace Refresh Needed
          </h2>
          <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            An app update or temporary loading issue interrupted this screen. Your offline study
            progress and bookmarks remain safely preserved.
          </p>
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => void forceCleanWorkspaceReload()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Refresh &amp; Continue</span>
            </button>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, recovering: false, message: '' })}
              className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              Retry
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function StudyAppProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [activeLang, setActiveLangState] = useState<MediumId>(DEFAULT_LANG);
  const [langHydrated, setLangHydrated] = useState(false);
  const [catalog, setCatalog] = useState<CatalogManifestResponse | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [progressList, setProgressList] = useState<StudyProgressRecord[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [bookmarkPriorities, setBookmarkPriorities] = useState<Record<string, BookmarkPriority>>({});
  const [bookmarkNotes, setBookmarkNotes] = useState<Record<string, string>>({});
  const [studyGoal, setStudyGoal] = useState<StudyGoalSettings>(DEFAULT_STUDY_GOAL);
  const [activityDates, setActivityDates] = useState<string[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttemptRecord[]>([]);

  const firebasePromiseRef = useRef<Promise<FirebaseRuntimeModules> | null>(null);
  const authListenerAttachedRef = useRef(false);
  const userProfileReadyRef = useRef<{ uid: string; promise: Promise<boolean> } | null>(null);
  const progressWriteQueueRef = useRef<Map<string, Promise<void>>>(new Map());
  const unsubRef = useRef<{
    auth: (() => void) | null;
    progress: (() => void) | null;
    bookmarks: (() => void) | null;
    attempts: (() => void) | null;
  }>({
    auth: null,
    progress: null,
    bookmarks: null,
    attempts: null,
  });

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
          const db = clientMod.getAppletDb();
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
              preferredMedium: 'en',
              createdAt: fsMod.serverTimestamp(),
              updatedAt: fsMod.serverTimestamp(),
            };
            if (targetUser.email && targetUser.email.trim()) {
              profilePayload.email = targetUser.email.trim().slice(0, 180);
            }
            try {
              await fsMod.setDoc(userDocRef, profilePayload);
            } catch (createErr) {
              // If another tab created the profile concurrently, verify it now exists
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
            // Non-fatal fallback to offline persistence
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
   * Lazily initializes Firebase Auth + provisioned Applet Firestore DB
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
      unsubRef.current.progress?.();
      unsubRef.current.bookmarks?.();
      unsubRef.current.attempts?.();
      unsubRef.current.progress = null;
      unsubRef.current.bookmarks = null;
      unsubRef.current.attempts = null;

      if (!nextUser) {
        userProfileReadyRef.current = null;
        setUser(null);
        setAuthReady(true);
        safeRemoveLocal(STORAGE_KEYS.authSession);
        return;
      }

      safeWriteLocal(STORAGE_KEYS.authSession, '1');

      // Ensure parent UserProfile document exists BEFORE exposing authenticated user state
      // so subcollection writes (`progress`, `bookmarks`, `quiz_attempts`) always satisfy Master Gate.
      await ensureUserProfileDoc(nextUser);

      setUser(nextUser);
      setAuthReady(true);

      const db = clientMod.getAppletDb();

      // Attach bounded live listeners ONLY to the provisioned applet DB when authenticated
      const progressPath = `users/${nextUser.uid}/progress`;
      unsubRef.current.progress = fsMod.onSnapshot(
        fsMod.query(
          fsMod.collection(db, progressPath),
          fsMod.where('userId', '==', nextUser.uid),
          fsMod.limit(50),
        ),
        (snap) => {
          const items: StudyProgressRecord[] = snap.docs
            .map((d) => {
              const data = d.data();
              const rawMed = typeof data.medium === 'string' ? data.medium.toLowerCase() : DEFAULT_LANG;
              const safeMedium: ContentMedium = isContentMedium(rawMed)
                ? (rawMed as ContentMedium)
                : DEFAULT_LANG;
              return {
                chapterKey: String(data.chapterKey ?? d.id),
                medium: safeMedium,
                classSlug: String(data.classSlug ?? ''),
                subjectSlug: String(data.subjectSlug ?? ''),
                chapterSlug: String(data.chapterSlug ?? ''),
                chapterTitle: String(data.chapterTitle ?? ''),
                subjectName: String(data.subjectSlug ?? '').replace(/-/g, ' '),
                className: String(data.classSlug ?? '').replace('-', ' '),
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

          if (items.length > 0) {
            setProgressList(items);
            safeWriteLocal(STORAGE_KEYS.progress, items);
          }
        },
        (err) => {
          try {
            clientMod.handleFirestoreError(err, clientMod.OperationType.LIST, progressPath);
          } catch {
            // Keep offline local state intact
          }
        },
      );

      const bookmarksPath = `users/${nextUser.uid}/bookmarks`;
      unsubRef.current.bookmarks = fsMod.onSnapshot(
        fsMod.query(
          fsMod.collection(db, bookmarksPath),
          fsMod.where('userId', '==', nextUser.uid),
          fsMod.limit(50),
        ),
        (snap) => {
          const existingLocal = safeReadLocalArray(STORAGE_KEYS.bookmarks, sanitizeBookmarkRecord);
          const localMetaByKey = new Map(existingLocal.map((b) => [b.chapterKey, b]));
          const items: BookmarkRecord[] = snap.docs.map((d) => {
            const data = d.data();
            const key = String(data.chapterKey ?? d.id);
            const prev = localMetaByKey.get(key);
            return {
              id: d.id,
              chapterKey: key,
              title: String(data.title ?? ''),
              href: normalizeStoredHref(data.href),
              subjectName: prev?.subjectName || '',
              className: prev?.className || '',
              createdAtIso:
                data.createdAt && typeof data.createdAt.toDate === 'function'
                  ? data.createdAt.toDate().toISOString()
                  : new Date().toISOString(),
            };
          });
          setBookmarks(items);
          safeWriteLocal(STORAGE_KEYS.bookmarks, items);
        },
        (err) => {
          try {
            clientMod.handleFirestoreError(err, clientMod.OperationType.LIST, bookmarksPath);
          } catch {
            // Keep offline state
          }
        },
      );

      const attemptsPath = `users/${nextUser.uid}/quiz_attempts`;
      unsubRef.current.attempts = fsMod.onSnapshot(
        fsMod.query(
          fsMod.collection(db, attemptsPath),
          fsMod.where('userId', '==', nextUser.uid),
          fsMod.limit(50),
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
          if (items.length > 0) {
            setQuizAttempts(items);
            safeWriteLocal(STORAGE_KEYS.attempts, items);
          }
        },
        (err) => {
          try {
            clientMod.handleFirestoreError(err, clientMod.OperationType.LIST, attemptsPath);
          } catch {
            // Keep offline state
          }
        },
      );
    });

    return mods;
  }, [loadFirebaseModules, ensureUserProfileDoc]);

  // 1. Hydrate theme, offline study state, strip marketing params, and restore session ONLY if previously signed in
  useEffect(() => {
    let active = true;
    const isDarkDom = document.documentElement.classList.contains('dark');
    const savedTheme = safeReadLocal<ThemeMode | null>(STORAGE_KEYS.theme, null);
    const initial: ThemeMode = savedTheme ?? (isDarkDom ? 'dark' : 'light');
    syncDocumentTheme(initial);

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

    queueMicrotask(() => {
      if (!active) return;
      setTheme(initial);
      setActiveLangState(storedLang);
      setLangHydrated(true);
      if (cachedCatalog?.data && Array.isArray(cachedCatalog.data.items)) {
        setCatalog(cachedCatalog.data);
      }
      setProgressList(safeReadLocalArray(STORAGE_KEYS.progress, sanitizeProgressRecord));
      setBookmarks(safeReadLocalArray(STORAGE_KEYS.bookmarks, sanitizeBookmarkRecord));
      setBookmarkPriorities(
        safeReadLocal<Record<string, BookmarkPriority>>(STORAGE_KEYS.bookmarkPriorities, {}),
      );
      setBookmarkNotes(safeReadLocal<Record<string, string>>(STORAGE_KEYS.bookmarkNotes, {}));
      setStudyGoal(safeReadStudyGoal());
      setActivityDates(
        safeReadLocalArray(STORAGE_KEYS.activityDates, (v) =>
          typeof v === 'string' && v.trim() ? v.trim() : null,
        ),
      );
      setQuizAttempts(safeReadLocalArray(STORAGE_KEYS.attempts, sanitizeQuizAttemptRecord));
      if (!hasPriorAuthSession) {
        setAuthReady(true);
      }
    });

    // Load single CDN-cached lightweight catalog manifest (0 Firestore reads per visitor)
    if (!hasFreshCatalog) {
      void fetch('/api/catalog', { cache: 'default' })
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

    // Strip marketing & PWA launch tracking params without reload (Pillar 3)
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

    // Only hydrate Firebase SDK if this browser already has an authenticated user session
    if (hasPriorAuthSession) {
      void ensureFirebaseActivated();
    }

    const currentUnsubs = unsubRef.current;
    return () => {
      active = false;
      if (mediaQuery && typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleSystemThemeChange);
      }
      currentUnsubs.auth?.();
      currentUnsubs.progress?.();
      currentUnsubs.bookmarks?.();
      currentUnsubs.attempts?.();
      currentUnsubs.auth = null;
      currentUnsubs.progress = null;
      currentUnsubs.bookmarks = null;
      currentUnsubs.attempts = null;
      authListenerAttachedRef.current = false;
    };
  }, [ensureFirebaseActivated]);

  const setActiveLang = useCallback((nextLang: MediumId) => {
    const normalized = normalizePreferredLang(nextLang);
    setActiveLangState(normalized);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LANG_STORAGE_KEY, normalized);
      } catch {
        // Ignore storage quota / private mode errors
      }
    }
  }, []);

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

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const { authMod, clientMod } = await ensureFirebaseActivated();
      await authMod.signInWithPopup(
        clientMod.getFirebaseAuth(),
        clientMod.getGoogleProvider(),
      );
      safeWriteLocal(STORAGE_KEYS.authSession, '1');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sign in with Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Sign-in popup could not complete. Please allow popups and try again.');
      }
    } finally {
      setSigningIn(false);
    }
  }, [ensureFirebaseActivated]);

  const signOutUser = useCallback(async () => {
    safeRemoveLocal(STORAGE_KEYS.authSession);
    if (!firebasePromiseRef.current) {
      setUser(null);
      return;
    }
    try {
      const { authMod, clientMod } = await loadFirebaseModules();
      await authMod.signOut(clientMod.getFirebaseAuth());
    } catch {
      // Ignore signout error
    }
  }, [loadFirebaseModules]);

  const logActivityToday = useCallback(() => {
    const todayKey = toLocalDateKey(new Date());
    if (!todayKey) return;
    setActivityDates((prev) => {
      const updated = [todayKey, ...prev.slice(0, 119)];
      safeWriteLocal(STORAGE_KEYS.activityDates, updated);
      return updated;
    });
  }, []);

  const upsertProgress = useCallback(
    async (entry: Omit<StudyProgressRecord, 'updatedAtIso'>) => {
      const nowIso = new Date().toISOString();
      const fullRecord: StudyProgressRecord = { ...entry, updatedAtIso: nowIso };
      logActivityToday();

      setProgressList((prev) => {
        const filtered = prev.filter((p) => p.chapterKey !== entry.chapterKey);
        const updated = [fullRecord, ...filtered].slice(0, 50);
        safeWriteLocal(STORAGE_KEYS.progress, updated);
        return updated;
      });

      if (!user) return;
      const safeKey = sanitizeFirestoreId(entry.chapterKey);
      const docPath = `users/${user.uid}/progress/${safeKey}`;
      const queueKey = `${user.uid}:${safeKey}`;

      // Serialize writes per chapterKey so React StrictMode double-effects or rapid tab switches
      // never race two concurrent `create` calls (where the 2nd hits `allow update` with createdAt).
      const prevTask = progressWriteQueueRef.current.get(queueKey) ?? Promise.resolve();
      const currentTask = prevTask
        .catch(() => undefined)
        .then(async () => {
          const profileReady = await ensureUserProfileDoc(user);
          if (!profileReady) return;

          try {
            const { fsMod, clientMod } = await loadFirebaseModules();
            const db = clientMod.getAppletDb();
            const ref = fsMod.doc(db, 'users', user.uid, 'progress', safeKey);
            const safeTitle =
              (entry.chapterTitle || 'NCERT Chapter').trim().slice(0, 180) || 'NCERT Chapter';
            const safePercent = Math.min(100, Math.max(0, Math.round(entry.percentComplete)));
            const safeCompleted = Boolean(entry.completed);

            const updatePayload = {
              lastModule: entry.lastModule,
              percentComplete: safePercent,
              completed: safeCompleted,
              chapterTitle: safeTitle,
              updatedAt: fsMod.serverTimestamp(),
            };

            const existingSnap = await fsMod.getDoc(ref);
            if (existingSnap.exists()) {
              await fsMod.updateDoc(ref, updatePayload);
            } else {
              try {
                await fsMod.setDoc(ref, {
                  userId: user.uid,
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
                });
              } catch (createErr) {
                // If the document already existed on the server (e.g., created from another tab
                // or stale cache), update ONLY the 5 rule-allowed mutable fields.
                const errCode = (createErr as { code?: string })?.code;
                if (errCode === 'permission-denied') {
                  await fsMod.updateDoc(ref, updatePayload);
                } else {
                  throw createErr;
                }
              }
            }
          } catch (err) {
            try {
              const { clientMod } = await loadFirebaseModules();
              clientMod.handleFirestoreError(err, clientMod.OperationType.WRITE, docPath);
            } catch {
              // Offline progress already saved locally
            }
          }
        });

      progressWriteQueueRef.current.set(queueKey, currentTask);
      await currentTask;
    },
    [user, loadFirebaseModules, ensureUserProfileDoc, logActivityToday],
  );

  const recordChapterVisit = useCallback(
    async (entry: Omit<StudyProgressRecord, 'updatedAtIso'>) => {
      await upsertProgress(entry);
    },
    [upsertProgress],
  );

  const toggleChapterComplete = useCallback(
    async (entry: Omit<StudyProgressRecord, 'updatedAtIso'>) => {
      const existing = progressList.find((p) => p.chapterKey === entry.chapterKey);
      const nextCompleted = !(existing?.completed ?? entry.completed);
      await upsertProgress({
        ...entry,
        completed: nextCompleted,
        percentComplete: nextCompleted ? 100 : 40,
      });
    },
    [progressList, upsertProgress],
  );

  const isBookmarked = useCallback(
    (chapterKey: string) => bookmarks.some((b) => b.chapterKey === chapterKey),
    [bookmarks],
  );

  const toggleBookmark = useCallback(
    async (item: {
      chapterKey: string;
      title: string;
      href: string;
      subjectName: string;
      className: string;
    }) => {
      const safeId = sanitizeFirestoreId(item.chapterKey);
      const already = bookmarks.some((b) => b.chapterKey === item.chapterKey);

      if (already) {
        setBookmarks((prev) => {
          const next = prev.filter((b) => b.chapterKey !== item.chapterKey);
          safeWriteLocal(STORAGE_KEYS.bookmarks, next);
          return next;
        });
        if (user) {
          const path = `users/${user.uid}/bookmarks/${safeId}`;
          try {
            const { fsMod, clientMod } = await loadFirebaseModules();
            await fsMod.deleteDoc(
              fsMod.doc(clientMod.getAppletDb(), 'users', user.uid, 'bookmarks', safeId),
            );
          } catch (err) {
            try {
              const { clientMod } = await loadFirebaseModules();
              clientMod.handleFirestoreError(err, clientMod.OperationType.DELETE, path);
            } catch {
              // Offline state updated
            }
          }
        }
      } else {
        const record: BookmarkRecord = {
          id: safeId,
          chapterKey: item.chapterKey,
          title: item.title.slice(0, 180),
          href: item.href.slice(0, 256),
          subjectName: item.subjectName,
          className: item.className,
          createdAtIso: new Date().toISOString(),
        };
        setBookmarks((prev) => {
          const next = [record, ...prev];
          safeWriteLocal(STORAGE_KEYS.bookmarks, next);
          return next;
        });
        if (user) {
          const path = `users/${user.uid}/bookmarks/${safeId}`;
          try {
            const profileReady = await ensureUserProfileDoc(user);
            if (!profileReady) return;
            const { fsMod, clientMod } = await loadFirebaseModules();
            const bmRef = fsMod.doc(clientMod.getAppletDb(), 'users', user.uid, 'bookmarks', safeId);
            const existingBm = await fsMod.getDoc(bmRef);
            if (!existingBm.exists()) {
              await fsMod.setDoc(bmRef, {
                userId: user.uid,
                chapterKey: safeId,
                title: (item.title || 'NCERT Chapter').trim().slice(0, 180) || 'NCERT Chapter',
                href: normalizeStoredHref(item.href).slice(0, 256) || '/',
                createdAt: fsMod.serverTimestamp(),
              });
            }
          } catch (err) {
            try {
              const { clientMod } = await loadFirebaseModules();
              clientMod.handleFirestoreError(err, clientMod.OperationType.CREATE, path);
            } catch {
              // Offline state updated
            }
          }
        }
      }
    },
    [bookmarks, user, loadFirebaseModules, ensureUserProfileDoc],
  );

  const setBookmarkPriority = useCallback((chapterKey: string, priority: BookmarkPriority) => {
    setBookmarkPriorities((prev) => {
      const next = { ...prev, [chapterKey]: priority };
      safeWriteLocal(STORAGE_KEYS.bookmarkPriorities, next);
      return next;
    });
  }, []);

  const setBookmarkNote = useCallback((chapterKey: string, note: string) => {
    const trimmed = note.slice(0, 220);
    setBookmarkNotes((prev) => {
      const next = { ...prev };
      if (trimmed.trim()) {
        next[chapterKey] = trimmed;
      } else {
        delete next[chapterKey];
      }
      safeWriteLocal(STORAGE_KEYS.bookmarkNotes, next);
      return next;
    });
  }, []);

  const updateStudyGoal = useCallback((patch: Partial<StudyGoalSettings>) => {
    setStudyGoal((prev) => {
      const next: StudyGoalSettings = {
        dailyTarget:
          typeof patch.dailyTarget === 'number'
            ? Math.max(1, Math.min(10, Math.round(patch.dailyTarget)))
            : prev.dailyTarget,
        focusClassSlug:
          typeof patch.focusClassSlug === 'string' && patch.focusClassSlug.trim()
            ? patch.focusClassSlug
            : prev.focusClassSlug,
      };
      safeWriteLocal(STORAGE_KEYS.studyGoal, next);
      return next;
    });
  }, []);

  const recordQuizAttempt = useCallback(
    async (attempt: {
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
    }) => {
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

      const localRecord: QuizAttemptRecord = {
        id: attemptId,
        ...attempt,
        score: safeScore,
        total: safeTotal,
        wrongCount: safeWrong,
        skippedCount: safeSkipped,
        durationSeconds: safeDuration,
        createdAtIso: new Date().toISOString(),
      };
      logActivityToday();
      setQuizAttempts((prev) => {
        const next = [localRecord, ...prev].slice(0, 50);
        safeWriteLocal(STORAGE_KEYS.attempts, next);
        return next;
      });

      if (!user) return;
      const path = `users/${user.uid}/quiz_attempts/${attemptId}`;
      try {
        const profileReady = await ensureUserProfileDoc(user);
        if (!profileReady) return;
        const { fsMod, clientMod } = await loadFirebaseModules();
        const payload: Record<string, unknown> = {
          userId: user.uid,
          chapterKey: sanitizeFirestoreId(attempt.chapterKey),
          tier: attempt.tier,
          score: safeScore,
          total: safeTotal,
          accuracyPercent: Math.max(0, Math.min(100, Math.round(attempt.accuracyPercent))),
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
          fsMod.doc(clientMod.getAppletDb(), 'users', user.uid, 'quiz_attempts', attemptId),
          payload,
        );
      } catch (err) {
        try {
          const { clientMod } = await loadFirebaseModules();
          clientMod.handleFirestoreError(err, clientMod.OperationType.CREATE, path);
        } catch {
          // Offline record preserved
        }
      }
    },
    [user, loadFirebaseModules, ensureUserProfileDoc, logActivityToday],
  );

  const latestReading = progressList[0] ?? null;

  const progressMap = useMemo(() => {
    const map = new Map<string, { record: StudyProgressRecord; rank: number }>();
    progressList.forEach((rec, idx) => {
      map.set(rec.chapterKey, { record: rec, rank: idx });
    });
    return map;
  }, [progressList]);

  const getChapterReadingStatus = useCallback(
    (chapterKey: string): ChapterReadingStatus => {
      const hit = progressMap.get(chapterKey);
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
    [progressMap],
  );

  const value = useMemo<StudyContextValue>(
    () => ({
      theme,
      toggleTheme,
      activeLang,
      langHydrated,
      setActiveLang,
      catalog,
      availableMediums,
      user,
      authReady,
      signingIn,
      authError,
      signInWithGoogle,
      signOutUser,
      progressList,
      latestReading,
      bookmarks,
      bookmarkPriorities,
      bookmarkNotes,
      studyGoal,
      activityDates,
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
    }),
    [
      theme,
      toggleTheme,
      activeLang,
      langHydrated,
      setActiveLang,
      catalog,
      availableMediums,
      user,
      authReady,
      signingIn,
      authError,
      signInWithGoogle,
      signOutUser,
      progressList,
      latestReading,
      bookmarks,
      bookmarkPriorities,
      bookmarkNotes,
      studyGoal,
      activityDates,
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
    ],
  );

  return (
    <FirestoreErrorBoundary>
      <StudyContext.Provider value={value}>{children}</StudyContext.Provider>
    </FirestoreErrorBoundary>
  );
}

export function useStudyApp(): StudyContextValue {
  const ctx = useContext(StudyContext);
  if (!ctx) {
    throw new Error('useStudyApp must be used within StudyAppProvider');
  }
  return ctx;
}
