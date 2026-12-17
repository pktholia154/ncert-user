# NCERT+ Studio — Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Default Deny with Verified Super-Admin Override**: All unspecified Firestore paths deny read and write for all non-admin users (`match /{document=**} { allow read, write: if isSuperAdmin(); }`), while granting the verified super-admin (`pardeep1984@gmail.com` with `email_verified == true`) full read/write access across both the Admin Content Generator and Frontend apps.
2. **Public Curriculum Read-Only**: `taxonomy`, `chapters`, `route_registry`, and `sitemap_manifest` are publicly readable for SSR/SEO discovery and strictly non-writable by non-admin clients.
3. **PII Isolation & Synced Analytics Integrity**: `/users/{userId}` stores email, displayName, study goals (`dailyTarget`, `focusClassSlug`), and bounded streak analytics (`currentStreak`, `longestStreak`, `totalStudyActions`, `todayDate`, `todayActionsCount`, `lastActiveDate`, `recentActivityDates`) and may ONLY be read or written by the authenticated owner (`request.auth.uid == userId`) with `request.auth.token.email_verified == true` on writes.
4. **Master Gate Relational Ownership**: Every subcollection under `/users/{userId}/(progress|quiz_attempts|bookmarks)/{docId}` verifies `isOwner(userId)` AND verifies the parent `/users/{userId}` document exists (`exists(/databases/$(database)/documents/users/$(userId))`) on create/update/delete, plus verifies `incoming().userId == request.auth.uid`.
5. **Terminal State Locking**: `quiz_attempts` records are written with `status == 'completed'` and are immutable (updates strictly denied) so students cannot tamper with historical quiz scores.
6. **Temporal Integrity**: `createdAt` on create and `updatedAt` on update must equal `request.time`. `createdAt` and `userId` are immutable after create.
7. **ID Poisoning, Array Bounds & Volumetric Guards**: Every document ID path variable is validated with `isValidId(id)` (`size <= 128`, `^[a-zA-Z0-9_\-]+$`), `recentActivityDates` is strictly bounded to `<= 90` `YYYY-MM-DD` strings with first-element type/pattern validation, and every string field enforces explicit `.size()` ceilings matching `firebase-blueprint.json`.
8. **Action-Based Bookmark Updates**: Bookmarks allow create, delete, and action-scoped updates limited strictly to `['priority', 'note', 'subjectName', 'className', 'updatedAt']` while keeping `userId`, `chapterKey`, `title`, `href`, and `createdAt` immutable.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Profile Create**: `{ "uid": "victim-uid", "displayName": "Attacker", "preferredMedium": "en" }` sent as `attacker-uid` -> MUST be `PERMISSION_DENIED`.
2. **Shadow Field Injection (Privilege Escalation)**: `{ "uid": "u1", "displayName": "User", "preferredMedium": "en", "isAdmin": true, "role": "admin" }` -> MUST be `PERMISSION_DENIED` by `hasOnly()`.
3. **Unverified Email Write**: Valid profile write with `email_verified: false` -> MUST be `PERMISSION_DENIED`.
4. **Cross-User PII Read**: `attacker-uid` calling `get` on `/users/victim-uid` -> MUST be `PERMISSION_DENIED`.
5. **Resource Poisoning via Oversized Document ID**: `create` at `/users/u1/bookmarks/<200-char-junk-id>` -> MUST be `PERMISSION_DENIED` by `isValidId()`.
6. **Resource Poisoning via Oversized String or Unbounded Activity Array**: `StudyBookmark` with `title` of 5,000 chars or `UserProfile.recentActivityDates` with >90 items or invalid date format -> MUST be `PERMISSION_DENIED`.
7. **Client Timestamp Forgery**: `StudyProgress` create with client timestamp `createdAt != request.time` -> MUST be `PERMISSION_DENIED`.
8. **Immutable Field Mutation (`createdAt` / `userId` / `chapterKey`)**: `StudyProgress` or `StudyBookmark` update attempting to modify `createdAt`, `userId`, or `chapterKey` -> MUST be `PERMISSION_DENIED` by `affectedKeys().hasOnly(...)` and immutability checks.
9. **Terminal State Tampering on Quiz Attempt**: `update` on `/users/u1/quiz_attempts/a1` attempting to raise `score` from 3 to 10 -> MUST be `PERMISSION_DENIED` (updates forbidden on terminal `completed` records).
10. **Invalid Value Bounds on Progress / Goals / Bookmark Priority**: `StudyProgress` with `percentComplete: 999`, `UserProfile` with `dailyTarget: 99` or `currentStreak: -1`, or `StudyBookmark` with `priority: "critical"` -> MUST be `PERMISSION_DENIED`.
11. **Public Catalog Tampering**: Signed-in student attempting to write to `/chapters/class-10-math-1` or `/taxonomy/en` -> MUST be `PERMISSION_DENIED`.
12. **Orphan Subcollection Write Without Parent User Doc**: Creating `/users/u1/progress/ch1` or `/users/u1/bookmarks/bm1` when `/users/u1` does not exist -> MUST be `PERMISSION_DENIED` by Master Gate `exists(...)`.
