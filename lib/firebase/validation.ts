export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const VALID_DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const VALID_SLUG_REGEX = /^[a-z0-9-]+$/;
export const VALID_MEDIUMS = [
  'en',
  'hi',
  'ta',
  'te',
  'kn',
  'ml',
  'mr',
  'gu',
  'bn',
  'pa',
  'ur',
  'or',
  'as',
] as const;
export const VALID_CONTENT_MEDIUMS = [...VALID_MEDIUMS, 'nil'] as const;
export const VALID_MODULES = [
  'overview',
  'notes',
  'solutions',
  'important-questions',
  'quiz',
] as const;
export const VALID_QUIZ_TIERS = ['foundation', 'board', 'competitive'] as const;
export const VALID_BOOKMARK_PRIORITIES = ['high', 'normal', 'low'] as const;

export type MediumCode = (typeof VALID_MEDIUMS)[number];
export type ContentMediumCode = (typeof VALID_CONTENT_MEDIUMS)[number];
export type StudyModuleSlug = (typeof VALID_MODULES)[number];
export type QuizTier = (typeof VALID_QUIZ_TIERS)[number];
export type BookmarkPriorityCode = (typeof VALID_BOOKMARK_PRIORITIES)[number];

export interface ValidationResult {
  valid: boolean;
  reason?: string;
}

export function isValidFirestoreId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && VALID_ID_REGEX.test(id);
}

export function isValidDateKey(val: unknown): val is string {
  return typeof val === 'string' && val.length === 10 && VALID_DATE_KEY_REGEX.test(val);
}

export function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned.length > 0 ? cleaned : 'default_id';
}

export function validateUserProfilePayload(
  payload: Record<string, unknown>,
  authUid: string,
  targetUserId: string,
  emailVerified: boolean,
): ValidationResult {
  if (!emailVerified) return { valid: false, reason: 'Email must be verified' };
  if (!isValidFirestoreId(targetUserId)) return { valid: false, reason: 'Invalid userId path' };
  if (authUid !== targetUserId) return { valid: false, reason: 'Cross-user write forbidden' };

  const requiredKeys = ['uid', 'displayName', 'preferredMedium', 'createdAt', 'updatedAt'];
  const allowedKeys = new Set([
    ...requiredKeys,
    'email',
    'dailyTarget',
    'focusClassSlug',
    'currentStreak',
    'longestStreak',
    'totalStudyActions',
    'todayDate',
    'todayActionsCount',
    'lastActiveDate',
    'recentActivityDates',
  ]);
  const keys = Object.keys(payload);
  for (const req of requiredKeys) {
    if (!(req in payload)) return { valid: false, reason: `Missing required field: ${req}` };
  }
  for (const key of keys) {
    if (!allowedKeys.has(key)) return { valid: false, reason: `Shadow field forbidden: ${key}` };
  }

  if (payload.uid !== authUid || typeof payload.uid !== 'string' || payload.uid.length > 128) {
    return { valid: false, reason: 'Identity spoofing detected on uid' };
  }
  if (
    typeof payload.displayName !== 'string' ||
    payload.displayName.length < 1 ||
    payload.displayName.length > 120
  ) {
    return { valid: false, reason: 'Invalid displayName length' };
  }
  if (
    'email' in payload &&
    (typeof payload.email !== 'string' || payload.email.length > 180)
  ) {
    return { valid: false, reason: 'Invalid email field' };
  }
  if (!VALID_MEDIUMS.includes(payload.preferredMedium as MediumCode)) {
    return { valid: false, reason: 'Invalid preferredMedium' };
  }
  if (
    'dailyTarget' in payload &&
    (typeof payload.dailyTarget !== 'number' ||
      !Number.isInteger(payload.dailyTarget) ||
      payload.dailyTarget < 1 ||
      payload.dailyTarget > 10)
  ) {
    return { valid: false, reason: 'Invalid dailyTarget' };
  }
  if (
    'focusClassSlug' in payload &&
    (typeof payload.focusClassSlug !== 'string' ||
      payload.focusClassSlug.length < 1 ||
      payload.focusClassSlug.length > 64 ||
      !VALID_SLUG_REGEX.test(payload.focusClassSlug))
  ) {
    return { valid: false, reason: 'Invalid focusClassSlug' };
  }
  if (
    'currentStreak' in payload &&
    (typeof payload.currentStreak !== 'number' ||
      !Number.isInteger(payload.currentStreak) ||
      payload.currentStreak < 0 ||
      payload.currentStreak > 3650)
  ) {
    return { valid: false, reason: 'Invalid currentStreak' };
  }
  if (
    'longestStreak' in payload &&
    (typeof payload.longestStreak !== 'number' ||
      !Number.isInteger(payload.longestStreak) ||
      payload.longestStreak < 0 ||
      payload.longestStreak > 3650)
  ) {
    return { valid: false, reason: 'Invalid longestStreak' };
  }
  if (
    'totalStudyActions' in payload &&
    (typeof payload.totalStudyActions !== 'number' ||
      !Number.isInteger(payload.totalStudyActions) ||
      payload.totalStudyActions < 0 ||
      payload.totalStudyActions > 1000000)
  ) {
    return { valid: false, reason: 'Invalid totalStudyActions' };
  }
  if ('todayDate' in payload && !isValidDateKey(payload.todayDate)) {
    return { valid: false, reason: 'Invalid todayDate' };
  }
  if (
    'todayActionsCount' in payload &&
    (typeof payload.todayActionsCount !== 'number' ||
      !Number.isInteger(payload.todayActionsCount) ||
      payload.todayActionsCount < 0 ||
      payload.todayActionsCount > 500)
  ) {
    return { valid: false, reason: 'Invalid todayActionsCount' };
  }
  if ('lastActiveDate' in payload && !isValidDateKey(payload.lastActiveDate)) {
    return { valid: false, reason: 'Invalid lastActiveDate' };
  }
  if ('recentActivityDates' in payload) {
    if (
      !Array.isArray(payload.recentActivityDates) ||
      payload.recentActivityDates.length > 90 ||
      payload.recentActivityDates.some((d) => !isValidDateKey(d))
    ) {
      return { valid: false, reason: 'Invalid recentActivityDates' };
    }
  }
  return { valid: true };
}

export function validateStudyProgressPayload(
  payload: Record<string, unknown>,
  authUid: string,
  targetUserId: string,
  chapterKey: string,
  emailVerified: boolean,
  parentProfileExists: boolean,
  isServerTimestamp: boolean,
): ValidationResult {
  if (!emailVerified) return { valid: false, reason: 'Email must be verified' };
  if (!parentProfileExists) return { valid: false, reason: 'Master gate failed: parent user doc missing' };
  if (!isValidFirestoreId(targetUserId) || !isValidFirestoreId(chapterKey)) {
    return { valid: false, reason: 'Invalid path ID' };
  }
  if (authUid !== targetUserId) return { valid: false, reason: 'Cross-user write forbidden' };
  if (!isServerTimestamp) return { valid: false, reason: 'Timestamps must equal request.time' };

  const requiredKeys = [
    'userId',
    'chapterKey',
    'medium',
    'classSlug',
    'subjectSlug',
    'chapterSlug',
    'chapterTitle',
    'lastModule',
    'percentComplete',
    'completed',
    'createdAt',
    'updatedAt',
  ];
  const allowedKeys = new Set([...requiredKeys, 'subjectName', 'className']);
  const keys = Object.keys(payload);
  for (const req of requiredKeys) {
    if (!(req in payload)) return { valid: false, reason: `Missing required field: ${req}` };
  }
  for (const key of keys) {
    if (!allowedKeys.has(key)) return { valid: false, reason: `Shadow field forbidden: ${key}` };
  }

  if (payload.userId !== authUid) return { valid: false, reason: 'userId mismatch' };
  if (payload.chapterKey !== chapterKey) return { valid: false, reason: 'chapterKey mismatch' };
  if (!VALID_CONTENT_MEDIUMS.includes(payload.medium as ContentMediumCode)) {
    return { valid: false, reason: 'Invalid medium' };
  }
  if (typeof payload.classSlug !== 'string' || payload.classSlug.length < 1 || payload.classSlug.length > 64) {
    return { valid: false, reason: 'Invalid classSlug' };
  }
  if (typeof payload.subjectSlug !== 'string' || payload.subjectSlug.length < 1 || payload.subjectSlug.length > 64) {
    return { valid: false, reason: 'Invalid subjectSlug' };
  }
  if (typeof payload.chapterSlug !== 'string' || payload.chapterSlug.length < 1 || payload.chapterSlug.length > 128) {
    return { valid: false, reason: 'Invalid chapterSlug' };
  }
  if (typeof payload.chapterTitle !== 'string' || payload.chapterTitle.length < 1 || payload.chapterTitle.length > 180) {
    return { valid: false, reason: 'Invalid chapterTitle' };
  }
  if ('subjectName' in payload && (typeof payload.subjectName !== 'string' || payload.subjectName.length > 80)) {
    return { valid: false, reason: 'Invalid subjectName' };
  }
  if ('className' in payload && (typeof payload.className !== 'string' || payload.className.length > 64)) {
    return { valid: false, reason: 'Invalid className' };
  }
  if (!VALID_MODULES.includes(payload.lastModule as StudyModuleSlug)) {
    return { valid: false, reason: 'Invalid lastModule' };
  }
  if (
    typeof payload.percentComplete !== 'number' ||
    !Number.isInteger(payload.percentComplete) ||
    payload.percentComplete < 0 ||
    payload.percentComplete > 100
  ) {
    return { valid: false, reason: 'percentComplete out of 0..100 integer range' };
  }
  if (typeof payload.completed !== 'boolean') return { valid: false, reason: 'completed must be boolean' };

  return { valid: true };
}

export function validateQuizAttemptPayload(
  payload: Record<string, unknown>,
  authUid: string,
  targetUserId: string,
  attemptId: string,
  emailVerified: boolean,
  parentProfileExists: boolean,
  isUpdate: boolean,
): ValidationResult {
  if (isUpdate) return { valid: false, reason: 'Terminal quiz_attempts records are immutable' };
  if (!emailVerified) return { valid: false, reason: 'Email must be verified' };
  if (!parentProfileExists) return { valid: false, reason: 'Parent user profile missing' };
  if (!isValidFirestoreId(targetUserId) || !isValidFirestoreId(attemptId)) {
    return { valid: false, reason: 'Invalid ID' };
  }
  if (authUid !== targetUserId) return { valid: false, reason: 'Cross-user write forbidden' };

  const requiredKeys = [
    'userId',
    'chapterKey',
    'tier',
    'score',
    'total',
    'accuracyPercent',
    'status',
    'createdAt',
  ];
  const allowedKeys = new Set([
    ...requiredKeys,
    'quizId',
    'quizTitle',
    'durationSeconds',
    'wrongCount',
    'skippedCount',
  ]);
  for (const req of requiredKeys) {
    if (!(req in payload)) return { valid: false, reason: `Missing ${req}` };
  }
  for (const key of Object.keys(payload)) {
    if (!allowedKeys.has(key)) return { valid: false, reason: `Shadow field ${key}` };
  }
  if (payload.userId !== authUid) return { valid: false, reason: 'userId mismatch' };
  if (typeof payload.chapterKey !== 'string' || !isValidFirestoreId(payload.chapterKey)) {
    return { valid: false, reason: 'Invalid chapterKey' };
  }
  if (!VALID_QUIZ_TIERS.includes(payload.tier as QuizTier)) return { valid: false, reason: 'Invalid tier' };
  if (typeof payload.total !== 'number' || !Number.isInteger(payload.total) || payload.total < 1 || payload.total > 200) {
    return { valid: false, reason: 'Invalid total' };
  }
  if (
    typeof payload.score !== 'number' ||
    !Number.isInteger(payload.score) ||
    payload.score < 0 ||
    payload.score > payload.total
  ) {
    return { valid: false, reason: 'Invalid score' };
  }
  if (
    typeof payload.accuracyPercent !== 'number' ||
    !Number.isInteger(payload.accuracyPercent) ||
    payload.accuracyPercent < 0 ||
    payload.accuracyPercent > 100
  ) {
    return { valid: false, reason: 'Invalid accuracyPercent' };
  }
  if (payload.status !== 'completed') return { valid: false, reason: 'status must be completed' };
  if ('quizId' in payload && (typeof payload.quizId !== 'string' || !isValidFirestoreId(payload.quizId))) {
    return { valid: false, reason: 'Invalid quizId' };
  }
  if (
    'quizTitle' in payload &&
    (typeof payload.quizTitle !== 'string' || payload.quizTitle.length < 1 || payload.quizTitle.length > 180)
  ) {
    return { valid: false, reason: 'Invalid quizTitle' };
  }
  if (
    'durationSeconds' in payload &&
    (typeof payload.durationSeconds !== 'number' ||
      !Number.isInteger(payload.durationSeconds) ||
      payload.durationSeconds < 0 ||
      payload.durationSeconds > 14400)
  ) {
    return { valid: false, reason: 'Invalid durationSeconds' };
  }
  if (
    'wrongCount' in payload &&
    (typeof payload.wrongCount !== 'number' ||
      !Number.isInteger(payload.wrongCount) ||
      payload.wrongCount < 0 ||
      payload.wrongCount > payload.total)
  ) {
    return { valid: false, reason: 'Invalid wrongCount' };
  }
  if (
    'skippedCount' in payload &&
    (typeof payload.skippedCount !== 'number' ||
      !Number.isInteger(payload.skippedCount) ||
      payload.skippedCount < 0 ||
      payload.skippedCount > payload.total)
  ) {
    return { valid: false, reason: 'Invalid skippedCount' };
  }
  return { valid: true };
}

export function validateBookmarkPayload(
  payload: Record<string, unknown>,
  authUid: string,
  targetUserId: string,
  bookmarkId: string,
  emailVerified: boolean,
  parentProfileExists: boolean,
): ValidationResult {
  if (!emailVerified) return { valid: false, reason: 'Email must be verified' };
  if (!parentProfileExists) return { valid: false, reason: 'Parent profile missing' };
  if (!isValidFirestoreId(targetUserId) || !isValidFirestoreId(bookmarkId)) {
    return { valid: false, reason: 'Invalid bookmark ID' };
  }
  if (authUid !== targetUserId) return { valid: false, reason: 'Cross-user write forbidden' };

  const requiredKeys = ['userId', 'chapterKey', 'title', 'href', 'createdAt'];
  const allowedKeys = new Set([
    ...requiredKeys,
    'subjectName',
    'className',
    'priority',
    'note',
    'updatedAt',
  ]);
  for (const req of requiredKeys) {
    if (!(req in payload)) return { valid: false, reason: `Missing ${req}` };
  }
  for (const key of Object.keys(payload)) {
    if (!allowedKeys.has(key)) return { valid: false, reason: `Shadow field ${key}` };
  }
  if (payload.userId !== authUid) return { valid: false, reason: 'userId mismatch' };
  if (typeof payload.chapterKey !== 'string' || !isValidFirestoreId(payload.chapterKey)) {
    return { valid: false, reason: 'Invalid chapterKey' };
  }
  if (typeof payload.title !== 'string' || payload.title.length < 1 || payload.title.length > 180) {
    return { valid: false, reason: 'Invalid title length' };
  }
  if (typeof payload.href !== 'string' || payload.href.length < 1 || payload.href.length > 256) {
    return { valid: false, reason: 'Invalid href length' };
  }
  if ('subjectName' in payload && (typeof payload.subjectName !== 'string' || payload.subjectName.length > 80)) {
    return { valid: false, reason: 'Invalid subjectName' };
  }
  if ('className' in payload && (typeof payload.className !== 'string' || payload.className.length > 64)) {
    return { valid: false, reason: 'Invalid className' };
  }
  if (
    'priority' in payload &&
    !VALID_BOOKMARK_PRIORITIES.includes(payload.priority as BookmarkPriorityCode)
  ) {
    return { valid: false, reason: 'Invalid priority' };
  }
  if ('note' in payload && (typeof payload.note !== 'string' || payload.note.length > 220)) {
    return { valid: false, reason: 'Invalid note length' };
  }
  return { valid: true };
}
