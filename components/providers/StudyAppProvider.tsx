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
import type { User } from 'firebase/auth';
import { sanitizeFirestoreId } from '@/lib/firebase/validation';
import { toLocalDateKey } from '@/lib/study/analytics';
import type {
  BookmarkPriority,
  BookmarkRecord,
  ChapterReadingStatus,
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
};

const DEFAULT_STUDY_GOAL: StudyGoalSettings = {
  dailyTarget: 2,
  focusClassSlug: 'all',
};

type ThemeMode = 'light' | 'dark';

type FirebaseRuntimeModules = {
  authMod: typeof import('firebase/auth');
  fsMod: typeof import('firebase/firestore');
  clientMod: typeof import('@/lib/firebase/client');
};

interface StudyContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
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

function safeReadLocal<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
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

class FirestoreErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-12 max-w-xl rounded-xl border border-rose-200 bg-rose-50 p-6 text-slate-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-slate-100">
          <h2 className="font-display text-lg font-semibold">Study Workspace Recovery</h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            A data synchronization issue occurred. Your offline study progress remains preserved.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Continue Studying
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export function StudyAppProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>('light');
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
              return {
                chapterKey: String(data.chapterKey ?? d.id),
                medium: (data.medium === 'hi' ? 'hi' : 'en') as MediumId,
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
          const existingLocal = safeReadLocal<BookmarkRecord[]>(STORAGE_KEYS.bookmarks, []);
          const localMetaByKey = new Map(existingLocal.map((b) => [b.chapterKey, b]));
          const items: BookmarkRecord[] = snap.docs.map((d) => {
            const data = d.data();
            const key = String(data.chapterKey ?? d.id);
            const prev = localMetaByKey.get(key);
            return {
              id: d.id,
              chapterKey: key,
              title: String(data.title ?? ''),
              href: String(data.href ?? '/en'),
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
    document.documentElement.classList.toggle('dark', initial === 'dark');

    const hasPriorAuthSession =
      safeReadLocal<string | null>(STORAGE_KEYS.authSession, null) === '1';

    queueMicrotask(() => {
      if (!active) return;
      setTheme(initial);
      setProgressList(safeReadLocal<StudyProgressRecord[]>(STORAGE_KEYS.progress, []));
      setBookmarks(safeReadLocal<BookmarkRecord[]>(STORAGE_KEYS.bookmarks, []));
      setBookmarkPriorities(
        safeReadLocal<Record<string, BookmarkPriority>>(STORAGE_KEYS.bookmarkPriorities, {}),
      );
      setBookmarkNotes(safeReadLocal<Record<string, string>>(STORAGE_KEYS.bookmarkNotes, {}));
      setStudyGoal(safeReadLocal<StudyGoalSettings>(STORAGE_KEYS.studyGoal, DEFAULT_STUDY_GOAL));
      setActivityDates(safeReadLocal<string[]>(STORAGE_KEYS.activityDates, []));
      setQuizAttempts(safeReadLocal<QuizAttemptRecord[]>(STORAGE_KEYS.attempts, []));
      if (!hasPriorAuthSession) {
        setAuthReady(true);
      }
    });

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

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: ThemeMode = prev === 'light' ? 'dark' : 'light';
      document.documentElement.classList.toggle('dark', next === 'dark');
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
                  medium: entry.medium === 'hi' ? 'hi' : 'en',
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
                href: (item.href || '/en').trim().slice(0, 256) || '/en',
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
