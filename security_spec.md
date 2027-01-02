# Firestore Security Specification (`security_spec.md`)

## 1. Multi-Tenant Data Invariants
1. **Strict Tenant Ownership & Atomic Setup**:
   - Each hotel tenant lives under `/hotels/{hotelId}` where `hotelId == request.auth.uid` on initial setup (`!exists(...)`, `email_verified == true`), establishing immutable `ownerUid == request.auth.uid`.
   - `/hotels/{hotelId}`, `/hotels/{hotelId}/config/public`, and `/hotels/{hotelId}/config/private` must be created atomically in the same batch (`existsAfter` / `getAfter` invariants), and `/users/{uid}.hotelId` can only be bound to `request.auth.uid` once that hotel exists or is being created in the batch.
   - Initial `config/private.licenseExpiryDate` must be a valid `YYYY-MM-DD` date within `[request.time - 1d, request.time + 16d]` to enforce the 15-day trial window server-side (with timezone grace).
2. **Master Gate Cross-Tenant Isolation**:
   - Every subcollection under `/hotels/{hotelId}/...` derives authorization from `/hotels/{hotelId}` (`isHotelOwner(hotelId)` or `isHotelStaff(hotelId)` checking `/hotels/{hotelId}/hotel_staff/$(request.auth.uid)`), and verifies `incoming().ownerUid == get(hotelRootPath(hotelId)).data.ownerUid`.
3. **PII & Secret Isolation**:
   - `/users/{uid}` is strictly readable only by `request.auth.uid == uid` (`list` permanently denied).
   - Guest PII (`/hotels/{hotelId}/rooms/{roomId}`, `/hotels/{hotelId}/archive/{archiveId}`) and private hashes (`/hotels/{hotelId}/config/private`, `/hotels/{hotelId}/employees/{empId}`) are strictly unreadable by unauthenticated visitors, other hotel owners, or unauthorized Google accounts.
   - Public visitors may only read `/hotels/{hotelId}/config/public`, `/hotels/{hotelId}/hotel_media/{mediaId}` where `scope == 'public'`, and list `/hotels/{hotelId}/public_rooms` where `resource.data.isAvailable == true`.
4. **Tiered Update Boundaries**:
   - Staff (`EMP`) cannot modify room structural fields (`number`, `type`, `beds`, `images`, `rowIndex`, `ownerUid`), employee accounts, hotel settings (except `expenseCategories` and `serviceRoomNumbers`), or private license secrets.
   - `config/public.nextRowCounter` is monotonic on update (`>= existing().nextRowCounter`).
   - All `create` and `update` operations validate exact key sets (`hasAll`/`hasOnly` on create, `affectedKeys().hasOnly(...)` on update), immutable fields (`ownerUid`, `createdAt`, `rowIndex`, `id`), strict string `.size()` bounds, string list element bounds (`0..9` and last element), and server timestamp integrity (`request.time`).
5. **Path Hardening & Bounded Tracking**:
   - Every single-document operation enforces `isValidId()` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars) on document IDs.
   - `/hotels/{hotelId}/audit_logs/{logId}` is append-only for categories `['checkin', 'extend', 'checkout', 'booking']` (by `isHotelStaff`) and `'license'` (by `isSystemDeveloper()` only). Non-owner staff cannot spoof `actorRole == 'ADMIN'`. Readable only by `isHotelOwner(hotelId)` or `isSystemDeveloper()`, with `update` and `delete` permanently denied.
6. **Financial, HR & Operations Collections**:
   - `/hotels/{hotelId}/expenses/{expenseId}`: staff may create; owner may read/list/update/delete.
   - `/hotels/{hotelId}/vouchers/{voucherId}`: staff may create; owner may read/list/delete; `update` permanently denied.
   - `/hotels/{hotelId}/hr_entries/{entryId}`: owner-only create/read/list/delete; `update` permanently denied.
   - `/hotels/{hotelId}/hotel_media/{mediaId}`: staff may create `private` media (owner may create `public` or `private`); `update` denied; owner-only delete; base64 `dataUrl` capped at 400KB.
7. **Guest Passes & Service Requests**:
   - Guest ticket creation and cancellation must mirror atomically between `/hotels/{hotelId}/guest_passes/{passId}/tickets/{requestId}` and `/hotels/{hotelId}/service_requests/{requestId}` with full field-by-field equality verified via `serviceRequestsMatch()` and `getAfter()`.
   - Guests can only create `pending` requests with empty `staffReply`/`handledBy` and `staffRead == false`, and can only mark `guestReadReply == true` or cancel their own `pending` requests.
8. **Exclusive Developer License Authorization**:
   - `isSystemDeveloper()` strictly restricts license issuance, renewal, reactivation (`isExpired`/`isActivated`/`expiryMessage`, `licenseActive`/`licenseExpiryDate`), and `category == 'license'` audit logs **exclusively** to the verified account `agreenday83@gmail.com` (`email_verified == true`), with no Custom Claim fallback or secondary developer accounts.

## 2. Adversarial Verification Matrix (Expected `PERMISSION_DENIED`)
See `firestore.rules.test.ts` for all 22 cases:
1. Unauthenticated Room Read
2. Unauthenticated Archive PII List
3. Cross-Tenant Hijack via User Profile
4. Privilege Escalation via User Profile (`role: 'ADMIN'`)
5. Shadow Field Injection on Room Update
6. Unauthorized Structural Edit by Staff
7. Cross-Tenant Write Attack
8. Client Timestamp Forgery
9. Immutable `ownerUid` / `createdAt` Tampering
10. Path Poisoning ID (`> 128` chars)
11. Oversized String / Resource Exhaustion
12. Public Room Scrape Bypass (unfiltered `list`)
13. Unauthorized License Renewal Attempt
14. Owner Extending Own `licenseExpiryDate`
15. Empty / Lifetime `licenseExpiryDate` on Initial Setup
16. Staff Spoofing `category: 'license'` Audit Log
17. Far-Future Trial Date Forgery (`> 16` days from `request.time`)
18. Non-Owner Staff Spoofing `actorRole: 'ADMIN'` in `audit_logs`
19. Rolling Back `config/public.nextRowCounter`
20. Oversized Non-First Element in `carouselTexts`
21. Mismatched Guest Ticket vs `service_requests` Mirrored Write
22. Different Email With `developer: true` Custom Claim Attempting License Renewal

## 3. Recommended Follow-Up Hardening (Requires `src/` Changes)
These items intentionally remain backward-compatible until the frontend (`src/`) is reviewed and updated together:
- **Split secrets out of `config/private`** and restrict `employees/{empId}` reads so regular staff cannot read `adminPasswordHash`, `devPasswordHash`, other employees' PIN hashes, or salaries.
- **Enforce `employees.accessRole`** (`full`, `reception`, `housekeeping`, `accountant`) in security rules and restrict financial fields in `rooms/{roomId}` accordingly.
- **Require `passCode` verification or Anonymous Auth / Cloud Functions** for `guest_passes/{passId}` and `tickets` so knowing `passId` alone does not grant access.
- **Convert `rooms` numeric/date fields** from `string` to `number`/`int`/`timestamp` to match `archive`.
- **Enforce `isExpired` / `isActivated`** server-side across operational subcollections (while keeping `agreenday83@gmail.com` as the sole license issuer).
- **Migrate `hotel_media` base64 images** from Firestore documents to Firebase Storage.
- **Add strict `Content-Security-Policy`** header in `server.ts` after verifying all external domains called by `src/`.
