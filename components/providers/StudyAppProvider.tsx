'use client';

import React, {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  getAppletDb,
  getDefaultCurriculumDb,
  getFirebaseAuth,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from '@/lib/firebase/client';
import { sanitizeFirestoreId } from '@/lib/firebase/validation';
import type {
  BookmarkRecord,
  MediumId,
  ModuleSlug,
  QuizAttemptRecord,
  QuizTierId,
  StudyProgressRecord,
} from '@/lib/types/curriculum';

const STORAGE_KEYS = {
  theme: 'ncert_plus_theme',
  progress: 'ncert_plus_progress_v1',
  bookmarks: 'ncert_plus_bookmarks_v1',
  attempts: 'ncert_plus_attempts_v1',
};

type ThemeMode = 'light' | 'dark';

interface StudyContextValue {
  theme: ThemeMode;
  toggleTheme: () => void;
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  defaultDbStatus: 'connected' | 'auth-required' | 'checking';
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  progressList: StudyProgressRecord[];
  latestReading: StudyProgressRecord | null;
  bookmarks: BookmarkRecord[];
  quizAttempts: QuizAttemptRecord[];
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
  recordQuizAttempt: (attempt: {
    chapterKey: string;
    chapterTitle: string;
    tier: QuizTierId;
    score: number;
    total: number;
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
  const [defaultDbStatus, setDefaultDbStatus] = useState<
    'connected' | 'auth-required' | 'checking'
  >('checking');

  const [progressList, setProgressList] = useState<StudyProgressRecord[]>([]);
  const [bookmarks, setBookmarks] = useState<BookmarkRecord[]>([]);
  const [quizAttempts, setQuizAttempts] = useState<QuizAttemptRecord[]>([]);

  // 1. Hydrate theme, offline progress, and Pillar 3 marketing param cleanup post-mount
  useEffect(() => {
    let active = true;
    const isDarkDom = document.documentElement.classList.contains('dark');
    const savedTheme = safeReadLocal<ThemeMode | null>(STORAGE_KEYS.theme, null);
    const initial: ThemeMode = savedTheme ?? (isDarkDom ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', initial === 'dark');

    queueMicrotask(() => {
      if (!active) return;
      setTheme(initial);
      setProgressList(safeReadLocal<StudyProgressRecord[]>(STORAGE_KEYS.progress, []));
      setBookmarks(safeReadLocal<BookmarkRecord[]>(STORAGE_KEYS.bookmarks, []));
      setQuizAttempts(safeReadLocal<QuizAttemptRecord[]>(STORAGE_KEYS.attempts, []));
    });

    // Strip marketing tracking params without reload (Pillar 3)
    try {
      const url = new URL(window.location.href);
      const marketingParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid'];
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

    // Run mandatory Firebase connection probe
    void testFirestoreConnection();

    return () => {
      active = false;
    };
  }, []);

  // 2. Listen to Firebase Auth state & sync private user collections + verify (default) DB access
  useEffect(() => {
    const auth = getFirebaseAuth();
    let unsubProgress: (() => void) | null = null;
    let unsubBookmarks: (() => void) | null = null;
    let unsubAttempts: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      // Clean up prior listeners
      unsubProgress?.();
      unsubBookmarks?.();
      unsubAttempts?.();
      unsubProgress = null;
      unsubBookmarks = null;
      unsubAttempts = null;

      // Probe existing ncert-plus `(default)` Firestore database using allowed medium filter
      try {
        const defaultDb = getDefaultCurriculumDb();
        await getDocs(query(collection(defaultDb, 'taxonomy'), where('medium', '==', 'en'), limit(1)));
        setDefaultDbStatus('connected');
      } catch {
        setDefaultDbStatus('auth-required');
      }

      if (!nextUser) return;

      const db = getAppletDb();
      const userDocRef = doc(db, 'users', nextUser.uid);

      // Ensure parent UserProfile document exists (Master Gate prerequisite)
      try {
        const snap = await getDoc(userDocRef);
        if (!snap.exists()) {
          await setDoc(userDocRef, {
            uid: nextUser.uid,
            displayName: (nextUser.displayName || 'Student').slice(0, 120),
            email: (nextUser.email || '').slice(0, 180),
            preferredMedium: 'en',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, `users/${nextUser.uid}`);
        } catch {
          // Non-fatal fallback to offline persistence if rules block unverified account
        }
      }

      // Attach live listeners only when authenticated
      const progressPath = `users/${nextUser.uid}/progress`;
      unsubProgress = onSnapshot(
        query(collection(db, progressPath), where('userId', '==', nextUser.uid)),
        (snap) => {
          const items: StudyProgressRecord[] = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                chapterKey: String(data.chapterKey ?? d.id),
                medium: (data.medium === 'hi' ? 'hi' : 'en') as MediumId,
                classSlug: String(data.classSlug ?? 'class-10'),
                subjectSlug: String(data.subjectSlug ?? 'mathematics'),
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
            handleFirestoreError(err, OperationType.LIST, progressPath);
          } catch {
            // Keep offline local state intact
          }
        },
      );

      const bookmarksPath = `users/${nextUser.uid}/bookmarks`;
      unsubBookmarks = onSnapshot(
        query(collection(db, bookmarksPath), where('userId', '==', nextUser.uid)),
        (snap) => {
          const items: BookmarkRecord[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              chapterKey: String(data.chapterKey ?? d.id),
              title: String(data.title ?? ''),
              href: String(data.href ?? '/en'),
              subjectName: '',
              className: '',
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
            handleFirestoreError(err, OperationType.LIST, bookmarksPath);
          } catch {
            // Keep offline state
          }
        },
      );

      const attemptsPath = `users/${nextUser.uid}/quiz_attempts`;
      unsubAttempts = onSnapshot(
        query(collection(db, attemptsPath), where('userId', '==', nextUser.uid)),
        (snap) => {
          const items: QuizAttemptRecord[] = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                chapterKey: String(data.chapterKey ?? ''),
                chapterTitle: String(data.chapterKey ?? '').replace(/_/g, ' '),
                tier: (data.tier ?? 'foundation') as QuizTierId,
                score: Number(data.score ?? 0),
                total: Number(data.total ?? 1),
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
            handleFirestoreError(err, OperationType.LIST, attemptsPath);
          } catch {
            // Keep offline state
          }
        },
      );
    });

    return () => {
      unsubAuth();
      unsubProgress?.();
      unsubBookmarks?.();
      unsubAttempts?.();
    };
  }, []);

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
      await signInWithPopup(getFirebaseAuth(), googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to sign in with Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Sign-in popup could not complete. Please allow popups and try again.');
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(getFirebaseAuth());
    } catch {
      // Ignore signout error
    }
  }, []);

  const upsertProgress = useCallback(
    async (entry: Omit<StudyProgressRecord, 'updatedAtIso'>) => {
      const nowIso = new Date().toISOString();
      const fullRecord: StudyProgressRecord = { ...entry, updatedAtIso: nowIso };

      setProgressList((prev) => {
        const filtered = prev.filter((p) => p.chapterKey !== entry.chapterKey);
        const updated = [fullRecord, ...filtered].slice(0, 40);
        safeWriteLocal(STORAGE_KEYS.progress, updated);
        return updated;
      });

      if (!user) return;
      const safeKey = sanitizeFirestoreId(entry.chapterKey);
      const docPath = `users/${user.uid}/progress/${safeKey}`;
      try {
        const db = getAppletDb();
        const ref = doc(db, 'users', user.uid, 'progress', safeKey);
        const existingSnap = await getDoc(ref);
        if (existingSnap.exists()) {
          await setDoc(
            ref,
            {
              lastModule: entry.lastModule,
              percentComplete: Math.min(100, Math.max(0, Math.round(entry.percentComplete))),
              completed: Boolean(entry.completed),
              chapterTitle: entry.chapterTitle.slice(0, 180),
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        } else {
          await setDoc(ref, {
            userId: user.uid,
            chapterKey: safeKey,
            medium: entry.medium,
            classSlug: entry.classSlug.slice(0, 64),
            subjectSlug: entry.subjectSlug.slice(0, 64),
            chapterSlug: entry.chapterSlug.slice(0, 128),
            chapterTitle: entry.chapterTitle.slice(0, 180),
            lastModule: entry.lastModule,
            percentComplete: Math.min(100, Math.max(0, Math.round(entry.percentComplete))),
            completed: Boolean(entry.completed),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, docPath);
        } catch {
          // Offline progress already saved locally
        }
      }
    },
    [user],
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
            await deleteDoc(doc(getAppletDb(), 'users', user.uid, 'bookmarks', safeId));
          } catch (err) {
            try {
              handleFirestoreError(err, OperationType.DELETE, path);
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
            await setDoc(doc(getAppletDb(), 'users', user.uid, 'bookmarks', safeId), {
              userId: user.uid,
              chapterKey: safeId,
              title: item.title.slice(0, 180),
              href: item.href.slice(0, 256),
              createdAt: serverTimestamp(),
            });
          } catch (err) {
            try {
              handleFirestoreError(err, OperationType.CREATE, path);
            } catch {
              // Offline state updated
            }
          }
        }
      }
    },
    [bookmarks, user],
  );

  const recordQuizAttempt = useCallback(
    async (attempt: {
      chapterKey: string;
      chapterTitle: string;
      tier: QuizTierId;
      score: number;
      total: number;
      accuracyPercent: number;
    }) => {
      const attemptId = sanitizeFirestoreId(`att_${Date.now()}_${Math.floor(Math.random() * 9999)}`);
      const localRecord: QuizAttemptRecord = {
        id: attemptId,
        ...attempt,
        createdAtIso: new Date().toISOString(),
      };
      setQuizAttempts((prev) => {
        const next = [localRecord, ...prev].slice(0, 50);
        safeWriteLocal(STORAGE_KEYS.attempts, next);
        return next;
      });

      if (!user) return;
      const path = `users/${user.uid}/quiz_attempts/${attemptId}`;
      try {
        await setDoc(doc(getAppletDb(), 'users', user.uid, 'quiz_attempts', attemptId), {
          userId: user.uid,
          chapterKey: sanitizeFirestoreId(attempt.chapterKey),
          tier: attempt.tier,
          score: Math.max(0, Math.min(attempt.total, Math.round(attempt.score))),
          total: Math.max(1, Math.round(attempt.total)),
          accuracyPercent: Math.max(0, Math.min(100, Math.round(attempt.accuracyPercent))),
          status: 'completed',
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.CREATE, path);
        } catch {
          // Offline record preserved
        }
      }
    },
    [user],
  );

  const latestReading = progressList[0] ?? null;

  const value = useMemo<StudyContextValue>(
    () => ({
      theme,
      toggleTheme,
      user,
      authReady,
      signingIn,
      authError,
      defaultDbStatus,
      signInWithGoogle,
      signOutUser,
      progressList,
      latestReading,
      bookmarks,
      quizAttempts,
      recordChapterVisit,
      toggleChapterComplete,
      toggleBookmark,
      isBookmarked,
      recordQuizAttempt,
    }),
    [
      theme,
      toggleTheme,
      user,
      authReady,
      signingIn,
      authError,
      defaultDbStatus,
      signInWithGoogle,
      signOutUser,
      progressList,
      latestReading,
      bookmarks,
      quizAttempts,
      recordChapterVisit,
      toggleChapterComplete,
      toggleBookmark,
      isBookmarked,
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
