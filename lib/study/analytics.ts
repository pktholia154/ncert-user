import { getMediumPrefix, isNonDefaultMedium } from '@/lib/i18n/languages';
import type {
  BookmarkPriority,
  BookmarkRecord,
  ChapterSummaryDTO,
  QuizAttemptRecord,
  StudyProgressRecord,
} from '@/lib/types/curriculum';

export interface DayActivityPoint {
  dateKey: string; // YYYY-MM-DD
  dayShort: string; // Mon, Tue...
  dayNum: number;
  active: boolean;
  isToday: boolean;
  eventsCount: number;
}

export interface StreakSummary {
  currentStreak: number;
  longestStreak: number;
  activeDaysThisWeek: number;
  activeToday: boolean;
  todayActionsCount: number;
  last7Days: DayActivityPoint[];
}

export interface StudentRankInfo {
  title: string;
  titleHi: string;
  level: number;
  points: number;
  nextLevelPoints: number;
  progressPercent: number;
  nextTitle: string;
  nextTitleHi: string;
}

export interface SubjectProgressStat {
  subjectName: string;
  totalPublished: number;
  startedCount: number;
  completedCount: number;
  bookmarkedCount: number;
  completionPercent: number;
  avgQuizAccuracy: number | null;
}

export interface GroupedBookmarkItem {
  bookmark: BookmarkRecord;
  chapter: ChapterSummaryDTO | null;
  subjectName: string;
  className: string;
  gradeNumber: number;
  chapterNumber: number;
  bookTitle: string;
  priority: BookmarkPriority;
  note: string;
}

export interface ParentSubjectBookmarkGroup {
  groupKey: string;
  subjectName: string;
  className: string;
  gradeNumber: number;
  classCode: string;
  items: GroupedBookmarkItem[];
  highPriorityCount: number;
  urgentCount: number;
  readingCount: number;
  completedCount: number;
}

export function toLocalDateKey(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseGradeNumber(classSlugOrName: string): number {
  const match = classSlugOrName.match(/\d+/);
  return match ? Number(match[0]) : 99;
}

export interface PersistedStreakStats {
  longestStreak?: number;
  todayDate?: string;
  todayActionsCount?: number;
}

export interface ActivityAnalyticsUpdate {
  currentStreak: number;
  longestStreak: number;
  totalStudyActions: number;
  todayDate: string;
  todayActionsCount: number;
  lastActiveDate: string;
  recentActivityDates: string[];
}

/**
 * Computes consecutive streak lengths from a set of YYYY-MM-DD date keys relative to `now`.
 */
export function computeStreaksFromDateKeys(
  dateKeys: Iterable<string>,
  now: Date,
): { currentStreak: number; longestStreak: number } {
  const uniqueSet = new Set<string>();
  for (const raw of dateKeys) {
    if (raw && raw.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      uniqueSet.add(raw);
    }
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = toLocalDateKey(today);
  const activeToday = uniqueSet.has(todayKey);

  let currentStreak = 0;
  const startOffset = activeToday ? 0 : 1;
  for (let offset = startOffset; offset < 365; offset++) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - offset);
    if (uniqueSet.has(toLocalDateKey(dt))) {
      currentStreak += 1;
    } else {
      break;
    }
  }

  const sorted = Array.from(uniqueSet).sort();
  let longestStreak = 0;
  let running = 0;
  let prevTime: number | null = null;
  for (const key of sorted) {
    const [y, m, d] = key.split('-').map(Number);
    const utcMs = Date.UTC(y, m - 1, d);
    if (prevTime !== null && utcMs - prevTime === 86400000) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
    prevTime = utcMs;
  }

  return {
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
  };
}

/**
 * Produces the next bounded Firestore analytics update when a signed-in student logs a study action.
 */
export function computeNextActivityAnalytics(
  prev: {
    recentActivityDates: string[];
    longestStreak: number;
    todayDate: string;
    todayActionsCount: number;
    totalStudyActions: number;
  },
  now: Date = new Date(),
): ActivityAnalyticsUpdate {
  const todayKey = toLocalDateKey(now);
  const uniqueDates = new Set<string>();
  if (todayKey) uniqueDates.add(todayKey);
  for (const raw of prev.recentActivityDates) {
    if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      uniqueDates.add(raw);
    }
  }
  const recentActivityDates = Array.from(uniqueDates)
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 90);

  const { currentStreak, longestStreak } = computeStreaksFromDateKeys(recentActivityDates, now);
  const nextTodayCount =
    prev.todayDate === todayKey
      ? Math.min(500, Math.max(0, prev.todayActionsCount) + 1)
      : 1;
  const nextTotalActions = Math.min(1000000, Math.max(0, prev.totalStudyActions) + 1);

  return {
    currentStreak: Math.min(3650, currentStreak),
    longestStreak: Math.min(3650, Math.max(prev.longestStreak, longestStreak, currentStreak)),
    totalStudyActions: nextTotalActions,
    todayDate: todayKey,
    todayActionsCount: nextTodayCount,
    lastActiveDate: todayKey,
    recentActivityDates,
  };
}

/**
 * Deterministically computes current streak, longest streak, today's study actions,
 * and the rolling 7-day consistency grid from real synced reading, quiz, bookmark, and activity dates.
 */
export function computeStreakSummary(
  progressList: StudyProgressRecord[],
  quizAttempts: QuizAttemptRecord[],
  bookmarks: BookmarkRecord[],
  recordedActivityDates: string[],
  now: Date | null = null,
  persistedStats?: PersistedStreakStats,
): StreakSummary {
  if (!now) {
    const placeholderDays: DayActivityPoint[] = Array.from({ length: 7 }, (_, idx) => ({
      dateKey: `day-${idx}`,
      dayShort: '—',
      dayNum: 0,
      active: false,
      isToday: idx === 6,
      eventsCount: 0,
    }));
    return {
      currentStreak: 0,
      longestStreak: 0,
      activeDaysThisWeek: 0,
      activeToday: false,
      todayActionsCount: 0,
      last7Days: placeholderDays,
    };
  }

  const countsByDay = new Map<string, number>();

  const registerDate = (raw: string | undefined) => {
    if (!raw) return;
    const key = raw.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : toLocalDateKey(raw);
    if (!key) return;
    countsByDay.set(key, (countsByDay.get(key) ?? 0) + 1);
  };

  for (const d of recordedActivityDates) registerDate(d);
  for (const p of progressList) registerDate(p.updatedAtIso);
  for (const q of quizAttempts) registerDate(q.createdAtIso);
  for (const b of bookmarks) registerDate(b.createdAtIso);

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = toLocalDateKey(today);
  const persistedTodayCount =
    persistedStats?.todayDate === todayKey && typeof persistedStats.todayActionsCount === 'number'
      ? Math.max(0, persistedStats.todayActionsCount)
      : 0;
  const computedTodayCount = countsByDay.get(todayKey) ?? 0;
  const todayActionsCount = Math.max(computedTodayCount, persistedTodayCount);
  const activeToday = todayActionsCount > 0;
  if (activeToday && !countsByDay.has(todayKey)) {
    countsByDay.set(todayKey, todayActionsCount);
  }

  // Build rolling 7-day strip (6 days ago -> today)
  const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const last7Days: DayActivityPoint[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - offset);
    const key = toLocalDateKey(dt);
    const eventsCount = key === todayKey ? todayActionsCount : (countsByDay.get(key) ?? 0);
    last7Days.push({
      dateKey: key,
      dayShort: dayLabels[dt.getDay()],
      dayNum: dt.getDate(),
      active: eventsCount > 0,
      isToday: offset === 0,
      eventsCount,
    });
  }

  const activeDaysThisWeek = last7Days.filter((d) => d.active).length;
  const { currentStreak, longestStreak } = computeStreaksFromDateKeys(countsByDay.keys(), now);

  return {
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak, persistedStats?.longestStreak ?? 0),
    activeDaysThisWeek,
    activeToday,
    todayActionsCount,
    last7Days,
  };
}

/**
 * Deterministic student mastery rank based strictly on verifiable study milestones:
 * - Each started chapter: 10 pts
 * - Each completed chapter: +25 pts
 * - Each quiz attempt: +15 pts (+10 bonus if >= 80% accuracy)
 * - Each streak day: +5 pts
 */
export function computeStudentRank(
  progressList: StudyProgressRecord[],
  quizAttempts: QuizAttemptRecord[],
  currentStreak: number,
): StudentRankInfo {
  const started = progressList.length;
  const completed = progressList.filter((p) => p.completed).length;
  const highAccuracyQuizzes = quizAttempts.filter((q) => q.accuracyPercent >= 80).length;

  const points =
    started * 10 +
    completed * 25 +
    quizAttempts.length * 15 +
    highAccuracyQuizzes * 10 +
    currentStreak * 5;

  const tiers = [
    { min: 0, title: 'Curious Learner', titleHi: 'जिज्ञासु विद्यार्थी' },
    { min: 60, title: 'Consistent Reader', titleHi: 'नियमित पाठक' },
    { min: 180, title: 'Syllabus Explorer', titleHi: 'पाठ्यक्रम अन्वेषक' },
    { min: 360, title: 'Board Challenger', titleHi: 'बोर्ड चैलेंजर' },
    { min: 650, title: 'NCERT Scholar', titleHi: 'NCERT विद्वान' },
    { min: 1000, title: 'Master Achiever', titleHi: 'शीर्ष साधक' },
  ];

  let idx = 0;
  for (let i = 0; i < tiers.length; i++) {
    if (points >= tiers[i].min) idx = i;
  }

  const currentTier = tiers[idx];
  const nextTier = tiers[Math.min(idx + 1, tiers.length - 1)];
  const span = Math.max(1, nextTier.min - currentTier.min);
  const progressPercent =
    idx === tiers.length - 1
      ? 100
      : points === 0
        ? 0
        : Math.min(100, Math.max(4, Math.round(((points - currentTier.min) / span) * 100)));

  return {
    title: currentTier.title,
    titleHi: currentTier.titleHi,
    level: idx + 1,
    points,
    nextLevelPoints: nextTier.min,
    progressPercent,
    nextTitle: nextTier.title,
    nextTitleHi: nextTier.titleHi,
  };
}

/**
 * Computes subject-wise progress & quiz performance against live published chapters.
 */
export function computeSubjectProgress(
  allChapters: ChapterSummaryDTO[],
  progressList: StudyProgressRecord[],
  bookmarks: BookmarkRecord[],
  quizAttempts: QuizAttemptRecord[],
  focusClassSlug?: string,
): SubjectProgressStat[] {
  const scopedChapters =
    focusClassSlug && focusClassSlug !== 'all'
      ? allChapters.filter((ch) => ch.classSlug === focusClassSlug)
      : allChapters;

  const chaptersToUse = scopedChapters.length > 0 ? scopedChapters : allChapters;
  const chapterByKey = new Map<string, ChapterSummaryDTO>();
  const subjectTotals = new Map<string, { total: number; keys: Set<string> }>();

  for (const ch of chaptersToUse) {
    chapterByKey.set(ch.chapterKey, ch);
    const subj = ch.subjectName || 'General';
    if (!subjectTotals.has(subj)) {
      subjectTotals.set(subj, { total: 0, keys: new Set() });
    }
    const bucket = subjectTotals.get(subj)!;
    bucket.total += 1;
    bucket.keys.add(ch.chapterKey);
  }

  const progressByKey = new Map(progressList.map((p) => [p.chapterKey, p]));
  const bookmarkKeys = new Set(bookmarks.map((b) => b.chapterKey));

  const results: SubjectProgressStat[] = [];

  for (const [subjectName, bucket] of subjectTotals.entries()) {
    let startedCount = 0;
    let completedCount = 0;
    let bookmarkedCount = 0;

    for (const key of bucket.keys) {
      const prog = progressByKey.get(key);
      if (prog) {
        startedCount += 1;
        if (prog.completed) completedCount += 1;
      }
      if (bookmarkKeys.has(key)) {
        bookmarkedCount += 1;
      }
    }

    const subjectQuizScores = quizAttempts
      .filter((att) => bucket.keys.has(att.chapterKey))
      .map((att) => att.accuracyPercent);

    const avgQuizAccuracy =
      subjectQuizScores.length > 0
        ? Math.round(
            subjectQuizScores.reduce((sum, s) => sum + s, 0) / subjectQuizScores.length,
          )
        : null;

    const weightedCompletion =
      bucket.total > 0
        ? Math.round(
            (Array.from(bucket.keys).reduce((acc, key) => {
              const p = progressByKey.get(key);
              if (!p) return acc;
              return acc + (p.completed ? 100 : p.percentComplete);
            }, 0) /
              (bucket.total * 100)) *
              100,
          )
        : 0;

    results.push({
      subjectName,
      totalPublished: bucket.total,
      startedCount,
      completedCount,
      bookmarkedCount,
      completionPercent: weightedCompletion,
      avgQuizAccuracy,
    });
  }

  return results.sort(
    (a, b) =>
      b.startedCount - a.startedCount ||
      b.totalPublished - a.totalPublished ||
      a.subjectName.localeCompare(b.subjectName),
  );
}

const PRIORITY_WEIGHT: Record<BookmarkPriority, number> = {
  high: 0,
  normal: 1,
  low: 2,
};

/**
 * Groups bookmarks systematically under Parent Subjects and orders them cleanly
 * by Class Grade -> Chapter Number (or Priority -> Class Grade -> Chapter Number).
 */
export function groupBookmarksByParentSubject(
  bookmarks: BookmarkRecord[],
  catalogChapters: ChapterSummaryDTO[],
  priorities: Record<string, BookmarkPriority>,
  notes: Record<string, string>,
  progressList: StudyProgressRecord[],
  sortMode: 'syllabus' | 'priority' = 'syllabus',
): ParentSubjectBookmarkGroup[] {
  const byKey = new Map(catalogChapters.map((c) => [c.chapterKey, c]));
  const byHref = new Map<string, ChapterSummaryDTO>();
  for (const c of catalogChapters) {
    const prefix = getMediumPrefix(c.medium);
    byHref.set(`${prefix}/${c.classSlug}/${c.subjectSlug}/${c.chapterSlug}`, c);
    // Also index legacy `/en/...` path for seamless migration of previously saved bookmarks
    if (!prefix) {
      byHref.set(`/en/${c.classSlug}/${c.subjectSlug}/${c.chapterSlug}`, c);
    }
  }
  const progressByKey = new Map(progressList.map((p) => [p.chapterKey, p]));

  const groupsMap = new Map<
    string,
    {
      subjectName: string;
      className: string;
      gradeNumber: number;
      items: GroupedBookmarkItem[];
    }
  >();

  for (const bm of bookmarks) {
    if (!bm || typeof bm !== 'object') continue;
    const rawHref = typeof bm.href === 'string' && bm.href.trim() ? bm.href.trim() : '/';
    const safeHref =
      rawHref === '/en' || rawHref === '/en/'
        ? '/'
        : rawHref.startsWith('/en/')
          ? rawHref.slice(3)
          : rawHref;
    const safeTitle =
      typeof bm.title === 'string' && bm.title.trim() ? bm.title : 'NCERT Chapter';
    const safeChapterKey =
      typeof bm.chapterKey === 'string' && bm.chapterKey.trim()
        ? bm.chapterKey
        : typeof bm.id === 'string' && bm.id.trim()
          ? bm.id
          : '';
    if (!safeChapterKey) continue;

    // Resolve canonical chapter metadata for both 3-segment root & 4-segment regional chapter paths
    const hrefParts = safeHref.split('/').filter(Boolean);
    const hasLangPrefix = hrefParts.length > 0 && isNonDefaultMedium(hrefParts[0]);
    const baseSegmentCount = hasLangPrefix ? 4 : 3;
    const basePath =
      hrefParts.length >= baseSegmentCount
        ? `/${hrefParts.slice(0, baseSegmentCount).join('/')}`
        : safeHref;
    const matched = byKey.get(safeChapterKey) ?? byHref.get(basePath) ?? null;

    const subjectName =
      matched?.subjectName ||
      (typeof bm.subjectName === 'string' ? bm.subjectName : '') ||
      inferSubjectFromHref(safeHref) ||
      'General Studies';

    const className =
      matched?.className ||
      (typeof bm.className === 'string' ? bm.className : '') ||
      inferClassFromHref(safeHref) ||
      'NCERT';

    const gradeNumber = parseGradeNumber(matched?.classSlug || className);
    const chapterNumber = matched?.number ?? 999;
    const bookTitle = matched?.bookTitle || subjectName;
    const priority: BookmarkPriority = priorities[safeChapterKey] ?? 'normal';
    const note = notes[safeChapterKey] ?? '';

    const normalizedBookmark: BookmarkRecord = {
      id: typeof bm.id === 'string' && bm.id ? bm.id : safeChapterKey,
      chapterKey: safeChapterKey,
      title: safeTitle,
      href: safeHref,
      subjectName,
      className,
      createdAtIso: typeof bm.createdAtIso === 'string' ? bm.createdAtIso : '',
    };

    const item: GroupedBookmarkItem = {
      bookmark: normalizedBookmark,
      chapter: matched,
      subjectName,
      className,
      gradeNumber,
      chapterNumber,
      bookTitle,
      priority,
      note,
    };

    const groupKey = `${subjectName}__${gradeNumber}`;
    if (!groupsMap.has(groupKey)) {
      groupsMap.set(groupKey, {
        subjectName,
        className,
        gradeNumber,
        items: [],
      });
    }
    groupsMap.get(groupKey)!.items.push(item);
  }

  return Array.from(groupsMap.entries())
    .sort(([, a], [, b]) => {
      const subjCmp = a.subjectName.localeCompare(b.subjectName);
      if (subjCmp !== 0) return subjCmp;
      return a.gradeNumber - b.gradeNumber;
    })
    .map(([groupKey, bucket]) => {
      const sortedItems = [...bucket.items].sort((a, b) => {
        if (sortMode === 'priority') {
          const pw = PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority];
          if (pw !== 0) return pw;
        }
        if (a.gradeNumber !== b.gradeNumber) return a.gradeNumber - b.gradeNumber;
        if (a.chapterNumber !== b.chapterNumber) return a.chapterNumber - b.chapterNumber;
        return String(a.bookmark.title || '').localeCompare(String(b.bookmark.title || ''));
      });

      let highPriorityCount = 0;
      let readingCount = 0;
      let completedCount = 0;

      for (const it of sortedItems) {
        if (it.priority === 'high') highPriorityCount += 1;
        const prog = progressByKey.get(it.bookmark.chapterKey);
        if (prog) {
          readingCount += 1;
          if (prog.completed) completedCount += 1;
        }
      }

      const classCode =
        bucket.gradeNumber < 99 ? String(bucket.gradeNumber).padStart(2, '0') : 'NC';

      return {
        groupKey,
        subjectName: bucket.subjectName,
        className: bucket.className,
        gradeNumber: bucket.gradeNumber,
        classCode,
        items: sortedItems,
        highPriorityCount,
        urgentCount: highPriorityCount,
        readingCount,
        completedCount,
      };
    });
}

function inferClassFromHref(href: string): string {
  const match = href.match(/\/(class-\d+)\b/i);
  if (!match) return '';
  return match[1].replace('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function inferSubjectFromHref(href: string): string {
  const parts = href.split('/').filter(Boolean);
  if (parts.length < 2) return '';
  const hasPrefix = parts[0] === 'en' || isNonDefaultMedium(parts[0]);
  const subjectIdx = hasPrefix ? 2 : 1;
  const raw = parts[subjectIdx];
  if (!raw) return '';
  return raw
    .split('-')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}
