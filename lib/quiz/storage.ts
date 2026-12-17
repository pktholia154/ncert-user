import type { CompletedQuizSnapshot, QuizSessionDraft } from '@/lib/quiz/analytics';

const LEGACY_STORAGE_KEY = 'ncert_plus_quiz_sessions_v2';
const USER_STORAGE_PREFIX = 'ncert_plus_quiz_sessions_v3_';

export interface ChapterQuizStore {
  drafts: Record<string, QuizSessionDraft>;
  history: Record<string, CompletedQuizSnapshot[]>;
}

type FullQuizStore = Record<string, ChapterQuizStore>;

const EMPTY_CHAPTER_STORE: ChapterQuizStore = {
  drafts: {},
  history: {},
};

function getStorageKey(uid?: string | null): string | null {
  if (!uid || !uid.trim()) return null;
  return `${USER_STORAGE_PREFIX}${uid.trim()}`;
}

export function clearLegacyQuizStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}

function readAll(uid?: string | null): FullQuizStore {
  if (typeof window === 'undefined') return {};
  const key = getStorageKey(uid);
  if (!key) return {};
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as FullQuizStore) : {};
  } catch {
    return {};
  }
}

function writeAll(store: FullQuizStore, uid?: string | null): void {
  if (typeof window === 'undefined') return;
  const key = getStorageKey(uid);
  if (!key) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(store));
  } catch {
    // Ignore private browsing / quota errors
  }
}

export function loadChapterQuizStore(chapterKey: string, uid?: string | null): ChapterQuizStore {
  const all = readAll(uid);
  const chapter = all[chapterKey];
  if (!chapter) return { drafts: {}, history: {} };
  return {
    drafts: chapter.drafts ?? {},
    history: chapter.history ?? {},
  };
}

export function saveQuizDraft(
  chapterKey: string,
  draft: QuizSessionDraft,
  uid?: string | null,
): ChapterQuizStore {
  const all = readAll(uid);
  const existing = all[chapterKey] ?? EMPTY_CHAPTER_STORE;
  const updated: ChapterQuizStore = {
    drafts: {
      ...existing.drafts,
      [draft.quizId]: draft,
    },
    history: existing.history ?? {},
  };
  all[chapterKey] = updated;
  writeAll(all, uid);
  return updated;
}

export function clearQuizDraft(
  chapterKey: string,
  quizId: string,
  uid?: string | null,
): ChapterQuizStore {
  const all = readAll(uid);
  const existing = all[chapterKey] ?? EMPTY_CHAPTER_STORE;
  const nextDrafts = { ...existing.drafts };
  delete nextDrafts[quizId];
  const updated: ChapterQuizStore = {
    drafts: nextDrafts,
    history: existing.history ?? {},
  };
  all[chapterKey] = updated;
  writeAll(all, uid);
  return updated;
}

export function saveCompletedQuizSnapshot(
  chapterKey: string,
  snapshot: CompletedQuizSnapshot,
  uid?: string | null,
): ChapterQuizStore {
  const all = readAll(uid);
  const existing = all[chapterKey] ?? EMPTY_CHAPTER_STORE;
  const nextDrafts = { ...existing.drafts };
  delete nextDrafts[snapshot.quizId];

  const prevHistory = existing.history?.[snapshot.quizId] ?? [];
  const nextQuizHistory = [snapshot, ...prevHistory].slice(0, 10);

  const updated: ChapterQuizStore = {
    drafts: nextDrafts,
    history: {
      ...(existing.history ?? {}),
      [snapshot.quizId]: nextQuizHistory,
    },
  };
  all[chapterKey] = updated;
  writeAll(all, uid);
  return updated;
}
