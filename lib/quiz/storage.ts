import type { CompletedQuizSnapshot, QuizSessionDraft } from '@/lib/quiz/analytics';

const STORAGE_KEY = 'ncert_plus_quiz_sessions_v2';

export interface ChapterQuizStore {
  drafts: Record<string, QuizSessionDraft>;
  history: Record<string, CompletedQuizSnapshot[]>;
}

type FullQuizStore = Record<string, ChapterQuizStore>;

const EMPTY_CHAPTER_STORE: ChapterQuizStore = {
  drafts: {},
  history: {},
};

function readAll(): FullQuizStore {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as FullQuizStore) : {};
  } catch {
    return {};
  }
}

function writeAll(store: FullQuizStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore private browsing / quota errors
  }
}

export function loadChapterQuizStore(chapterKey: string): ChapterQuizStore {
  const all = readAll();
  const chapter = all[chapterKey];
  if (!chapter) return { drafts: {}, history: {} };
  return {
    drafts: chapter.drafts ?? {},
    history: chapter.history ?? {},
  };
}

export function saveQuizDraft(chapterKey: string, draft: QuizSessionDraft): ChapterQuizStore {
  const all = readAll();
  const existing = all[chapterKey] ?? EMPTY_CHAPTER_STORE;
  const updated: ChapterQuizStore = {
    drafts: {
      ...existing.drafts,
      [draft.quizId]: draft,
    },
    history: existing.history ?? {},
  };
  all[chapterKey] = updated;
  writeAll(all);
  return updated;
}

export function clearQuizDraft(chapterKey: string, quizId: string): ChapterQuizStore {
  const all = readAll();
  const existing = all[chapterKey] ?? EMPTY_CHAPTER_STORE;
  const nextDrafts = { ...existing.drafts };
  delete nextDrafts[quizId];
  const updated: ChapterQuizStore = {
    drafts: nextDrafts,
    history: existing.history ?? {},
  };
  all[chapterKey] = updated;
  writeAll(all);
  return updated;
}

export function saveCompletedQuizSnapshot(
  chapterKey: string,
  snapshot: CompletedQuizSnapshot,
): ChapterQuizStore {
  const all = readAll();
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
  writeAll(all);
  return updated;
}
