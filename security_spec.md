# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Singleton Initialization Lock**: `/hotel_config/public` and `/hotel_config/private` can only be created once (`!exists(...)`) by a verified Google user (`request.auth.token.email_verified == true`), establishing `ownerUid == request.auth.uid`.
2. **PII & Secret Isolation**:
   - Guest PII (`/rooms/{roomId}` guest fields, `/archive/{archiveId}`) and private hashes (`/hotel_config/private`, `/employees/{empId}`) are strictly unreadable by unauthenticated visitors or unauthorized Google accounts.
   - Public visitors may only read `/hotel_config/public` (business contact info + `isSetup` flag) and list `/public_rooms` where `resource.data.isAvailable == true`.
3. **Strict Identity & Role Verification**:
   - `isAdmin()` verifies `request.auth != null && request.auth.token.email_verified == true` and checks `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` or `hotel_config/public.ownerUid == request.auth.uid`.
   - `isHotelStaff()` permits `isAdmin()` or `exists(/databases/$(database)/documents/hotel_staff/$(request.auth.uid))`.
4. **Tiered Update Boundaries**:
   - Staff (`EMP`) cannot modify room structural fields (`number`, `type`, `beds`, `images`, `rowIndex`, `ownerUid`), employee accounts, hotel settings, or private license secrets.
   - All `create` and `update` operations validate exact key sets (`hasAll`/`hasOnly` on create, `affectedKeys().hasOnly(...)` on update), immutable fields (`ownerUid`, `createdAt`, `rowIndex`, `id`), strict string `.size()` bounds, and server timestamp integrity (`request.time`).
5. **Path Hardening**: Every single-document target checks `isValidId()` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars).
6. **Immutable Audit Trail**: `/audit_logs/{logId}` is append-only (`create` by `isHotelStaff()` with `actorUid == request.auth.uid`, `createdAt == request.time`, and matching `ownerUid`), readable strictly by `isAdmin()`, with `update` and `delete` permanently denied.

## 2. The "Dirty Dozen" Payloads (Expected `PERMISSION_DENIED`)
1. **Unauthenticated Room Read**: Anonymous client attempts `getDoc(doc(db, 'rooms', 'room_1'))` -> DENIED.
2. **Unauthenticated Archive PII List**: Anonymous client attempts `getDocs(collection(db, 'archive'))` -> DENIED.
3. **Unverified Email Admin Claim**: Signed-in user with `email_verified: false` tries `setDoc(doc(db, 'admins', uid), ...)` -> DENIED.
4. **Privilege Escalation via User Profile**: Non-admin user injects `{ uid, email, role: 'admin', ... }` into `/users/{uid}` -> DENIED by `hasOnly` schema key gate.
5. **Shadow Field Injection on Room Update**: Staff injects `{ ..., shadowFlag: true }` into `/rooms/{roomId}` -> DENIED by `affectedKeys().hasOnly(...)` + `isValidRoom`.
6. **Unauthorized Structural Edit by Staff**: Non-admin staff tries changing `number` or `images` on `/rooms/{roomId}` -> DENIED by Tier 2 `affectedKeys().hasOnly(...)`.
7. **Orphan / Forged `ownerUid` on Archive**: Staff creates `/archive/{id}` with `ownerUid: 'someone_else'` matching neither existing owner nor auth constraint -> DENIED by owner validation.
8. **Client Timestamp Forgery**: Client creates `/archive/{id}` with client-backdated `createdAt` instead of `serverTimestamp()` -> DENIED by `incoming().createdAt == request.time`.
9. **Immutable `createdAt` Tampering**: User updates `/users/{uid}` modifying `createdAt` -> DENIED by `incoming().createdAt == existing().createdAt`.
10. **Path Poisoning ID**: Client writes `/rooms/${'a'.repeat(300)}` or `/rooms/bad$id` -> DENIED by `isValidId(roomId)`.
11. **Oversized String / Resource Exhaustion**: Client writes 100KB string into `/rooms/{id}.notes` -> DENIED by `.size() <= 600`.
12. **Public Room Scrape Bypass**: Unauthenticated visitor queries `/public_rooms` without `where('isAvailable', '==', true)` -> DENIED by `allow list: if resource.data.isAvailable == true || isHotelStaff()`.
