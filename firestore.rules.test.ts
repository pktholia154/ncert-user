import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  validateUserProfilePayload,
  validateStudyProgressPayload,
  validateQuizAttemptPayload,
  validateBookmarkPayload,
  isValidFirestoreId,
} from './lib/firebase/validation';

const rulesSource = fs.readFileSync('firestore.rules', 'utf8');

test('firestore.rules enforces global default-deny catch-all (with verified super-admin override) and Eight Pillars primitives', () => {
  assert.match(rulesSource, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if isSuperAdmin\(\);/);
  assert.match(rulesSource, /function isSuperAdmin\(\)/);
  assert.match(rulesSource, /pardeep1984@gmail\.com/);
  assert.match(rulesSource, /function isValidId\(id\)/);
  assert.match(rulesSource, /function isValidMedium\(val\)/);
  assert.match(rulesSource, /function isValidContentMedium\(val\)/);
  assert.match(rulesSource, /function isValidDateKey\(val\)/);
  assert.match(rulesSource, /function isValidBookmarkPriority\(val\)/);
  assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rulesSource, /userProfileExists\(userId\)/);
  assert.match(rulesSource, /match \/modules\/\{moduleId\}/);
  assert.match(rulesSource, /match \/quiz_attempts\/\{attemptId\}[\s\S]*allow update: if false;/);
  assert.match(rulesSource, /recentActivityDates\.size\(\) <= 90/);
});

test('Multi-medium validation: UserProfile accepts regional mediums + synced analytics and rejects nil, while StudyProgress allows nil', () => {
  assert.equal(
    validateUserProfilePayload(
      {
        uid: 'u1',
        displayName: 'Student',
        preferredMedium: 'ta',
        dailyTarget: 3,
        focusClassSlug: 'class-10',
        currentStreak: 4,
        longestStreak: 12,
        totalStudyActions: 28,
        todayDate: '2026-12-16',
        todayActionsCount: 2,
        lastActiveDate: '2026-12-16',
        recentActivityDates: ['2026-12-16', '2026-12-15'],
        createdAt: 'server',
        updatedAt: 'server',
      },
      'u1',
      'u1',
      true,
    ).valid,
    true,
  );
  assert.equal(
    validateUserProfilePayload(
      {
        uid: 'u1',
        displayName: 'Student',
        preferredMedium: 'nil',
        createdAt: 'server',
        updatedAt: 'server',
      },
      'u1',
      'u1',
      true,
    ).valid,
    false,
  );
  assert.equal(
    validateStudyProgressPayload(
      {
        userId: 'u1',
        chapterKey: 'nil_class-6_hindi-malhar_ch1',
        medium: 'nil',
        classSlug: 'class-6',
        subjectSlug: 'hindi-malhar',
        chapterSlug: 'chapter-1-matrubhumi',
        chapterTitle: 'Matrubhumi',
        subjectName: 'Hindi',
        className: 'Class 6',
        lastModule: 'notes',
        percentComplete: 40,
        completed: false,
        createdAt: 'server',
        updatedAt: 'server',
      },
      'u1',
      'u1',
      'nil_class-6_hindi-malhar_ch1',
      true,
      true,
      true,
    ).valid,
    true,
  );
});

test('Dirty Dozen #1: Identity spoofing on user profile is rejected', () => {
  const res = validateUserProfilePayload(
    {
      uid: 'victim-uid',
      displayName: 'Attacker',
      preferredMedium: 'en',
      createdAt: 'server',
      updatedAt: 'server',
    },
    'attacker-uid',
    'attacker-uid',
    true,
  );
  assert.equal(res.valid, false);
});

test('Dirty Dozen #2: Shadow field privilege escalation (isAdmin/role) is rejected', () => {
  const res = validateUserProfilePayload(
    {
      uid: 'u1',
      displayName: 'Student',
      preferredMedium: 'en',
      isAdmin: true,
      role: 'admin',
      createdAt: 'server',
      updatedAt: 'server',
    },
    'u1',
    'u1',
    true,
  );
  assert.equal(res.valid, false);
});

test('Dirty Dozen #3: Unverified email write is rejected', () => {
  const res = validateUserProfilePayload(
    {
      uid: 'u1',
      displayName: 'Student',
      preferredMedium: 'en',
      createdAt: 'server',
      updatedAt: 'server',
    },
    'u1',
    'u1',
    false,
  );
  assert.equal(res.valid, false);
});

test('Dirty Dozen #4: Cross-user profile write is rejected', () => {
  const res = validateUserProfilePayload(
    {
      uid: 'u1',
      displayName: 'Student',
      preferredMedium: 'en',
      createdAt: 'server',
      updatedAt: 'server',
    },
    'u1',
    'victim-u2',
    true,
  );
  assert.equal(res.valid, false);
});

test('Dirty Dozen #5 & #6: Oversized ID, oversized strings, and unbounded activity arrays are rejected', () => {
  assert.equal(isValidFirestoreId('a'.repeat(129)), false);
  assert.equal(isValidFirestoreId('bad/id with spaces'), false);
  const res = validateBookmarkPayload(
    {
      userId: 'u1',
      chapterKey: 'en_class-10_math_ch1',
      title: 'X'.repeat(500),
      href: '/class-10/mathematics/real-numbers/notes',
      createdAt: 'server',
    },
    'u1',
    'u1',
    'bm1',
    true,
    true,
  );
  assert.equal(res.valid, false);

  const oversizedDates = Array.from({ length: 91 }, () => '2026-12-16');
  const arrayRes = validateUserProfilePayload(
    {
      uid: 'u1',
      displayName: 'Student',
      preferredMedium: 'en',
      recentActivityDates: oversizedDates,
      createdAt: 'server',
      updatedAt: 'server',
    },
    'u1',
    'u1',
    true,
  );
  assert.equal(arrayRes.valid, false);

  const badPriorityRes = validateBookmarkPayload(
    {
      userId: 'u1',
      chapterKey: 'en_class-10_math_ch1',
      title: 'Real Numbers',
      href: '/class-10/mathematics/real-numbers/notes',
      priority: 'critical',
      createdAt: 'server',
    },
    'u1',
    'u1',
    'bm1',
    true,
    true,
  );
  assert.equal(badPriorityRes.valid, false);
});

test('Dirty Dozen #7, #10, #12: Client timestamp forgery, invalid bounds, and orphan progress writes rejected', () => {
  const validBase = {
    userId: 'u1',
    chapterKey: 'en_class-10_mathematics_quadratic-equations',
    medium: 'en',
    classSlug: 'class-10',
    subjectSlug: 'mathematics',
    chapterSlug: 'quadratic-equations',
    chapterTitle: 'Quadratic Equations',
    lastModule: 'notes',
    percentComplete: 60,
    completed: false,
    createdAt: 'server',
    updatedAt: 'server',
  };
  // Client timestamp forgery (#7)
  assert.equal(
    validateStudyProgressPayload(validBase, 'u1', 'u1', validBase.chapterKey, true, true, false).valid,
    false,
  );
  // Invalid bounds (#10)
  assert.equal(
    validateStudyProgressPayload(
      { ...validBase, percentComplete: 999 },
      'u1',
      'u1',
      validBase.chapterKey,
      true,
      true,
      true,
    ).valid,
    false,
  );
  // Invalid goal bounds (#10)
  assert.equal(
    validateUserProfilePayload(
      {
        uid: 'u1',
        displayName: 'Student',
        preferredMedium: 'en',
        dailyTarget: 99,
        createdAt: 'server',
        updatedAt: 'server',
      },
      'u1',
      'u1',
      true,
    ).valid,
    false,
  );
  // Orphan write without parent user doc (#12)
  assert.equal(
    validateStudyProgressPayload(validBase, 'u1', 'u1', validBase.chapterKey, true, false, true).valid,
    false,
  );
  // Valid payload passes
  assert.equal(
    validateStudyProgressPayload(validBase, 'u1', 'u1', validBase.chapterKey, true, true, true).valid,
    true,
  );
});

test('Dirty Dozen #9: Terminal quiz attempt update tampering is rejected', () => {
  const attempt = {
    userId: 'u1',
    chapterKey: 'en_class-10_mathematics_quadratic-equations',
    quizId: 'quiz_1',
    quizTitle: 'Quiz 1: Foundation',
    tier: 'board',
    score: 4,
    total: 5,
    wrongCount: 1,
    skippedCount: 0,
    durationSeconds: 120,
    accuracyPercent: 80,
    status: 'completed',
    createdAt: 'server',
  };
  assert.equal(validateQuizAttemptPayload(attempt, 'u1', 'u1', 'att_1', true, true, true).valid, false);
  assert.equal(validateQuizAttemptPayload(attempt, 'u1', 'u1', 'att_1', true, true, false).valid, true);
  assert.equal(
    validateQuizAttemptPayload({ ...attempt, durationSeconds: 999999 }, 'u1', 'u1', 'att_1', true, true, false).valid,
    false,
  );
  assert.equal(
    validateQuizAttemptPayload({ ...attempt, quizId: 'bad/id' }, 'u1', 'u1', 'att_1', true, true, false).valid,
    false,
  );
});
