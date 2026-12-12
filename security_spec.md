# Cadence Security Specification (Phase 0)

## Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`profile`, `tempContext`, `workouts`, `activeWorkout`, `weeklyPlan`, `chatMessages`) is strictly owned by `userId == request.auth.uid` with a verified email (`request.auth.token.email_verified == true`).
2. Cross-user reads, blanket `isSignedIn()` reads, and unauthenticated writes are strictly forbidden across all paths.
3. All subcollection documents require their parent `/users/{userId}` document to exist on creation, must embed `uid == request.auth.uid`, and cannot reassign `uid` or `createdAt` on update.
4. All `create` and `update` timestamps (`createdAt`, `updatedAt`) must equal `request.time` (server timestamp).
5. All strings, arrays, and document IDs enforce strict `.size()` bounds and regex checks to prevent resource exhaustion and shadow fields.

## Dirty Dozen Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. Unauthenticated read or write to `/users/userA`.
2. Cross-user read (`get` or `list`) by `userB` against `/users/userA/profile/onboarding` or `/users/userA/workouts`.
3. Identity spoofing: `userA` attempting to create `/users/userA/workouts/w1` with `uid: "userB"`.
4. Shadow field injection: `userA` attempting to create `/users/userA/profile/onboarding` with an extra `{ isAdmin: true }` or `{ role: "admin" }` ghost field.
5. Immortal field tamper: `userA` attempting to update `createdAt` or `uid` on `/users/userA/profile/onboarding`.
6. Timestamp spoofing: `userA` submitting a client-supplied `updatedAt` timestamp instead of `request.time`.
7. Oversized ID poisoning: `userA` writing to `/users/userA/workouts/<150-char-invalid-id!>` with non-alphanumeric characters.
8. Oversized string poisoning: `userA` submitting `injuriesNotes` > 500 chars or `text` > 4000 chars.
9. Array type poisoning: `userA` submitting `goals: [12345]` (non-string array item) or > 10 items.
10. Unverified email spoofing: User with `email_verified: false` attempting a write to `/users/{uid}`.
11. Unbounded/unscoped `list` query without owner match on `resource.data.uid`.
12. Orphaned subcollection write before `/users/{uid}` root document exists.
