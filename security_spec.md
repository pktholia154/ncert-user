# NCERT+ Studio — Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Default Deny**: All unspecified Firestore paths deny read and write (`match /{document=**} { allow read, write: if false; }`).
2. **Public Curriculum Read-Only**: `taxonomy`, `chapters`, `route_registry`, and `sitemap_manifest` are publicly readable for SSR/SEO discovery and strictly non-writable by non-admin clients.
3. **PII Isolation**: `/users/{userId}` stores email and displayName and may ONLY be read or written by the authenticated owner (`request.auth.uid == userId`) with `request.auth.token.email_verified == true` on writes.
4. **Master Gate Relational Ownership**: Every subcollection under `/users/{userId}/(progress|quiz_attempts|bookmarks)/{docId}` verifies `isOwner(userId)` AND verifies the parent `/users/{userId}` document exists (`exists(/databases/$(database)/documents/users/$(userId))`) on create/update/delete, plus verifies `incoming().userId == request.auth.uid`.
5. **Terminal State Locking**: `quiz_attempts` records are written with `status == 'completed'` and are immutable (updates strictly denied) so students cannot tamper with historical quiz scores.
6. **Temporal Integrity**: `createdAt` on create and `updatedAt` on update must equal `request.time`. `createdAt` and `userId` are immutable after create.
7. **ID Poisoning & Volumetric Guards**: Every document ID path variable is validated with `isValidId(id)` (`size <= 128`, `^[a-zA-Z0-9_\-]+$`), and every string field enforces explicit `.size()` ceilings matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Profile Create**: `{ "uid": "victim-uid", "displayName": "Attacker", "preferredMedium": "en" }` sent as `attacker-uid` -> MUST be `PERMISSION_DENIED`.
2. **Shadow Field Injection (Privilege Escalation)**: `{ "uid": "u1", "displayName": "User", "preferredMedium": "en", "isAdmin": true, "role": "admin" }` -> MUST be `PERMISSION_DENIED` by `hasOnly()`.
3. **Unverified Email Write**: Valid profile write with `email_verified: false` -> MUST be `PERMISSION_DENIED`.
4. **Cross-User PII Read**: `attacker-uid` calling `get` on `/users/victim-uid` -> MUST be `PERMISSION_DENIED`.
5. **Resource Poisoning via Oversized Document ID**: `create` at `/users/u1/bookmarks/<200-char-junk-id>` -> MUST be `PERMISSION_DENIED` by `isValidId()`.
6. **Resource Poisoning via Oversized String**: `StudyBookmark` with `title` of 5,000 characters -> MUST be `PERMISSION_DENIED` by `size() <= 180`.
7. **Client Timestamp Forgery**: `StudyProgress` create with client timestamp `createdAt != request.time` -> MUST be `PERMISSION_DENIED`.
8. **Immutable Field Mutation (`createdAt` / `userId`)**: `StudyProgress` update attempting to modify `createdAt` or `userId` -> MUST be `PERMISSION_DENIED` by `affectedKeys().hasOnly(...)` and immutability checks.
9. **Terminal State Tampering on Quiz Attempt**: `update` on `/users/u1/quiz_attempts/a1` attempting to raise `score` from 3 to 10 -> MUST be `PERMISSION_DENIED` (updates forbidden on terminal `completed` records).
10. **Invalid Value Bounds on Progress**: `StudyProgress` with `percentComplete: 999` or `lastModule: "hacked"` -> MUST be `PERMISSION_DENIED`.
11. **Public Catalog Tampering**: Signed-in student attempting to write to `/chapters/class-10-math-1` or `/taxonomy/en` -> MUST be `PERMISSION_DENIED`.
12. **Orphan Subcollection Write Without Parent User Doc**: Creating `/users/u1/progress/ch1` when `/users/u1` does not exist -> MUST be `PERMISSION_DENIED` by Master Gate `exists(...)`.
