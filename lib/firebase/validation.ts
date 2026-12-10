export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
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

export type MediumCode = (typeof VALID_MEDIUMS)[number];
export type ContentMediumCode = (typeof VALID_CONTENT_MEDIUMS)[number];
export type StudyModuleSlug = (typeof VALID_MODULES)[number];
export type QuizTier = (typeof VALID_QUIZ_TIERS)[number];

export interface ValidationResult {
  valid: boolean;
  reason?: string;
}

export function isValidFirestoreId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && VALID_ID_REGEX.test(id);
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
  const allowedKeys = new Set([...requiredKeys, 'email']);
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
  const allowedKeys = new Set(requiredKeys);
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
  const allowedKeys = new Set(requiredKeys);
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
  return { valid: true };
}
