# Security Specification: LOOPA Cloud Model Library & Learning Database

## 1. Data Invariants
1. **Identity Integrity**: Every document in `learnedModels/{modelId}` must store `ownerUid == request.auth.uid` on creation, and `ownerUid` and `createdAt` are immutable thereafter.
2. **Email Verification**: Only authenticated users with `request.auth.token.email_verified == true` may create, update, or delete documents.
3. **PII Isolation**: No email addresses, phone numbers, or private credentials are stored in `learnedModels`. Only `ownerUid` and `authorName` (sanitized display name) are persisted.
4. **Strict Field & Schema Validation**: Document IDs must match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars). Every string, array, map, and number field enforces strict type, enum, and size boundaries. Unknown shadow fields are rejected via `hasAll` + `hasOnly` on create and `affectedKeys().hasOnly(...)` on update.
5. **Visibility-Scoped Reads & Queries**: Both `get` and `list` verify `existing().ownerUid == request.auth.uid || existing().visibility == 'public'`. Private models are strictly readable only by their owner.
6. **Temporal Integrity**: `createdAt` and `updatedAt` must strictly equal `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Create**: Anonymous/unauthenticated user attempts to create `/learnedModels/m1`.
2. **Unverified Email Write**: Signed-in user with `email_verified: false` attempts to create `/learnedModels/m2`.
3. **Identity Spoofing on Create**: User A attempts to create `/learnedModels/m3` with `ownerUid: "userB"`.
4. **Shadow Field Injection on Create**: User A includes `"isFeatured": true` or `"adminOverride": true` on create.
5. **Fake Initial Usage Count**: User A attempts to create `/learnedModels/m5` with `learnedUsageCount: 999` instead of `0`.
6. **Forged Timestamp on Create**: Client passes a past or future `createdAt` timestamp instead of `serverTimestamp()` (`request.time`).
7. **ID Poisoning**: Client attempts to create `/learnedModels/bad..id$123` or an ID longer than 128 characters.
8. **Resource Exhaustion (Oversized String / Array)**: Client sends a 5,000-char `prompt`, `tags` with 50 items, or `parts` with 40 items.
9. **Private Model Read/List Leak**: User B attempts `get` or `list` on User A's model with `visibility: "private"`.
10. **Unauthorized Update by Non-Owner**: User B attempts to overwrite `name`, `prompt`, or `parts` of User A's `public` model.
11. **Owner Mutating Immutable Fields**: User A attempts to change `ownerUid`, `createdAt`, or `sourceType` during an update.
12. **Usage Count Tampering**: User B attempts to set `learnedUsageCount: 500` or decrement it instead of incrementing by `+1`, or updates `learnedUsageCount` on a `private` model owned by User A.
