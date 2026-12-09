# Firestore Security Specification (`security_spec.md`)

## 1. Multi-Tenant Data Invariants
1. **Strict Tenant Ownership & Atomic Setup**:
   - Each hotel tenant lives under `/hotels/{hotelId}` where `hotelId == request.auth.uid` on initial setup (`!exists(...)`, `email_verified == true`), establishing immutable `ownerUid == request.auth.uid`.
   - `/hotels/{hotelId}`, `/hotels/{hotelId}/config/public`, and `/hotels/{hotelId}/config/private` must be created atomically in the same batch (`existsAfter` / `getAfter` invariants), and `/users/{uid}.hotelId` can only be bound to `request.auth.uid` once that hotel exists or is being created in the batch.
2. **Master Gate Cross-Tenant Isolation**:
   - Every subcollection under `/hotels/{hotelId}/...` derives authorization from `/hotels/{hotelId}` (`isHotelOwner(hotelId)` or `isHotelStaff(hotelId)` checking `/hotels/{hotelId}/hotel_staff/$(request.auth.uid)`), and verifies `incoming().ownerUid == get(hotelRootPath(hotelId)).data.ownerUid`.
3. **PII & Secret Isolation**:
   - `/users/{uid}` is strictly readable only by `request.auth.uid == uid` (`list` permanently denied).
   - Guest PII (`/hotels/{hotelId}/rooms/{roomId}`, `/hotels/{hotelId}/archive/{archiveId}`) and private hashes (`/hotels/{hotelId}/config/private`, `/hotels/{hotelId}/employees/{empId}`) are strictly unreadable by unauthenticated visitors, other hotel owners, or unauthorized Google accounts.
   - Public visitors may only read `/hotels/{hotelId}/config/public` and list `/hotels/{hotelId}/public_rooms` where `resource.data.isAvailable == true`.
4. **Tiered Update Boundaries**:
   - Staff (`EMP`) cannot modify room structural fields (`number`, `type`, `beds`, `images`, `rowIndex`, `ownerUid`), employee accounts, hotel settings, or private license secrets.
   - All `create` and `update` operations validate exact key sets (`hasAll`/`hasOnly` on create, `affectedKeys().hasOnly(...)` on update), immutable fields (`ownerUid`, `createdAt`, `rowIndex`, `id`), strict string `.size()` bounds, and server timestamp integrity (`request.time`).
5. **Path Hardening & Bounded Tracking**:
   - Every single-document operation enforces `isValidId()` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars) on document IDs.
   - `/hotels/{hotelId}/audit_logs/{logId}` is append-only strictly for categories `['checkin', 'extend', 'checkout', 'booking']`, readable only by `isHotelOwner(hotelId)`, with `update` and `delete` permanently denied.

## 2. The "Dirty Dozen" Payloads (Expected `PERMISSION_DENIED`)
1. **Unauthenticated Room Read**: Anonymous client calls `getDoc(doc(db, 'hotels', 'hotel_a', 'rooms', 'room_2'))` -> DENIED.
2. **Unauthenticated Archive PII List**: Anonymous client calls `getDocs(collection(db, 'hotels', 'hotel_a', 'archive'))` -> DENIED.
3. **Cross-Tenant Hijack via User Profile**: User B sets `/users/user_b.hotelId = 'hotel_a'` (not equal to `user_b`) -> DENIED.
4. **Privilege Escalation via User Profile**: User injects `{ uid, email, role: 'ADMIN', ... }` into `/users/{uid}` -> DENIED by `hasOnly` key gate.
5. **Shadow Field Injection on Room Update**: Staff injects `{ ..., hackedFlag: true }` into `/hotels/hotel_a/rooms/room_2` -> DENIED by `affectedKeys().hasOnly(...)` + `isValidRoom`.
6. **Unauthorized Structural Edit by Staff**: Staff tries changing `number` or `images` on `/hotels/hotel_a/rooms/room_2` -> DENIED by Tier 2 `affectedKeys().hasOnly(...)`.
7. **Cross-Tenant Write Attack**: Owner of `hotel_b` tries writing `/hotels/hotel_a/rooms/room_99` or reading `/hotels/hotel_a/config/private` -> DENIED by `isHotelOwner('hotel_a')`.
8. **Client Timestamp Forgery**: Client creates `/hotels/hotel_a/archive/arc_1` with backdated `createdAt` instead of `serverTimestamp()` -> DENIED by `incoming().createdAt == request.time`.
9. **Immutable `ownerUid` / `createdAt` Tampering**: Owner tries modifying `ownerUid` or `createdAt` on `/hotels/hotel_a` or `/users/{uid}` -> DENIED.
10. **Path Poisoning ID**: Client writes `/hotels/hotel_a/rooms/${'x'.repeat(200)}` -> DENIED by `isValidId(roomId)`.
11. **Oversized String / Resource Exhaustion**: Client writes 2KB string into `/hotels/hotel_a/rooms/room_2.notes` -> DENIED by `.size() <= 600`.
12. **Public Room Scrape Bypass**: Unauthenticated visitor queries `/hotels/hotel_a/public_rooms` without `where('isAvailable', '==', true)` -> DENIED by `allow list: if resource.data.isAvailable == true || isHotelStaff(hotelId)`.
