# Security Specification — Winter Letter Keepsake (`letters/{letterId}`)

## 1. Data Invariants
1. Default-deny catch-all at root of `/databases/{database}/documents`.
2. `letters/{letterId}` uses strict ID validation (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars).
3. Only the verified owner account (`request.auth.token.email_verified == true` and `request.auth.token.email == 'yslyn26@gmail.com'`) can `create`, `update`, or `delete` documents in `letters`.
4. Anyone visiting the published link can `get` a specific letter document (e.g. `/letters/main`), with NO blanket `allow list` scraping.
5. Every `create` and `update` passes `isValidLetter(incoming())`, enforcing exact required/allowed keys (`hasAll` + `hasOnly`), type checks, bounded string lengths, bounded list sizes (`photos <= 24`, `ornaments <= 12`, `starNotes <= 6`), immutable `ownerId` and `createdAt`, and server `request.time` timestamps.
6. No base64 blobs or unsafe `javascript:`/`data:` URLs are permitted in Firestore media fields. Only `""`, relative `/src/assets/...` paths, or `https://` / `http://` URLs are allowed.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated `create` on `/letters/main`
2. Unauthenticated `update` on `/letters/main`
3. Unauthenticated `delete` on `/letters/main`
4. Authenticated non-owner (`other@example.com`) `update` on `/letters/main`
5. Spoofed owner email with `email_verified: false` attempting `create`/`update`
6. Blanket `list` query across `/letters`
7. Shadow/Ghost field injection (`{ ..., isAdmin: true }`) on `create` or `update`
8. Spoofed `ownerId` not matching `request.auth.uid` on `create`
9. Mutating immutable `ownerId` or `createdAt` on `update`
10. Client-forged `createdAt` / `updatedAt` timestamp not equal to `request.time`
11. Resource exhaustion: `siteTitle` > 120 chars, `christmasLetter.body` > 10000 chars, or `photos.size() > 24`
12. Poisoned document ID (`/letters/../../bad!id`) or invalid `theme.accent` enum value
